import {
  type ChildProcess,
  execFile,
  spawn,
  spawnSync
} from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import path from "node:path"
import type { ShellBackend } from "./backend"
import { BackgroundPool, type Launcher, runWith } from "./shell"

/*
 * Comandos aislados: un contenedor de Docker por persona (o por sesión) que
 * solo ve su carpeta, montada como /workspace. Nada más del equipo: ni las
 * otras personas, ni las claves, ni el entorno de May-O.
 *
 *   - usuario sin privilegios, `--cap-drop ALL`, `no-new-privileges`
 *   - raíz de solo lectura; /tmp en memoria (también es el HOME)
 *   - límites de CPU, memoria (sin swap) y procesos
 *   - red apagada por defecto (`none`); o la que diga la configuración
 *   - cada comando corre con `docker exec` en su propio grupo de procesos:
 *     al pasar el tiempo (o con sh_stop) se mata el grupo entero dentro del
 *     contenedor, y si eso falla, el contenedor
 *   - el contenedor se crea al primer comando y se borra tras un rato sin
 *     uso, al cerrar May-O o con `dispose()`
 *
 * Usa el programa `docker` (Docker Engine, Docker Desktop o Podman con su
 * alias); no hay nada propio de un sistema aquí.
 */

export const WORKSPACE = "/workspace"

export const DOCKER_DEFAULTS = {
  program: "docker",
  image: "node:22-bookworm-slim",
  network: "none",
  cpus: 1,
  memory: "1g",
  pids: 256,
  tmpSize: "256m",
  idleMs: 15 * 60_000,
  scope: "mayo"
} as const

export interface DockerShellOptions {
  /** La carpeta de la persona: se monta como /workspace (lo único que ve). */
  root: string
  /** Un contenedor por clave (la persona o la sesión). */
  key: string
  /** Imagen (por defecto `node:22-bookworm-slim`). */
  image?: string
  /** `none` (sin red, por defecto), `bridge` o el nombre de una red propia. */
  network?: string
  cpus?: number
  /** Memoria máxima (`512m`, `1g`); sin swap. */
  memory?: string
  /** Procesos a la vez dentro del contenedor. */
  pids?: number
  /** Tamaño de /tmp (en memoria). */
  tmpSize?: string
  /** `uid:gid` sin privilegios (por defecto el de May-O, o 1000:1000). */
  user?: string
  /** Sin comandos durante este tiempo, el contenedor se borra. */
  idleMs?: number
  /** El programa (`docker`, o la ruta a él). */
  program?: string
  /** Etiqueta para encontrar los contenedores de este servidor (`pruneSandboxes`). */
  scope?: string
}

export type DockerStatus =
  { ok: true; version: string } | { ok: false; error: string }

/** ¿Responde Docker? (el programa y el servicio). */
export async function dockerStatus(
  program: string = DOCKER_DEFAULTS.program
): Promise<DockerStatus> {
  try {
    const version = await docker(
      program,
      ["version", "--format", "{{.Server.Version}}"],
      10_000
    )
    return { ok: true, version: version.trim() }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    return {
      ok: false,
      error:
        code === "ENOENT"
          ? `No encontré \`${program}\` en este equipo.`
          : firstLine((error as Error).message)
    }
  }
}

/** Borra los contenedores que quedaron de una corrida anterior (`scope`). */
export async function pruneSandboxes(
  scope: string = DOCKER_DEFAULTS.scope,
  program: string = DOCKER_DEFAULTS.program
): Promise<number> {
  const ids = (
    await docker(program, [
      "ps",
      "-aq",
      "--filter",
      `label=${LABEL}=${scope}`
    ]).catch(() => "")
  )
    .split(/\s+/)
    .filter(Boolean)
  if (ids.length > 0)
    await docker(program, ["rm", "-f", ...ids]).catch(() => {})
  return ids.length
}

/** La consola de sh_* dentro de un contenedor (ver arriba). */
export function dockerShell(options: DockerShellOptions): ShellBackend {
  // Lo que viene `undefined` (una configuración sin ese campo) no pisa el valor por defecto.
  const given = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  ) as DockerShellOptions
  const settings = { ...DOCKER_DEFAULTS, user: defaultUser(), ...given }
  const root = path.resolve(settings.root)
  const { program } = settings
  if (root.includes(",")) {
    throw new Error("La carpeta de la persona no puede tener comas (Docker).")
  }
  // `host` compartiría la red del equipo (sus puertos locales): no aísla.
  if (!/^[\w.-]+$/.test(settings.network) || settings.network === "host") {
    throw new Error(`Red de Docker no válida: «${settings.network}».`)
  }
  // La clave puede traer cualquier cosa: slug legible + hash (sin choques).
  const name = `${slug(settings.scope)}-sbx-${slug(settings.key).slice(0, 40)}-${createHash("sha256").update(settings.key).digest("hex").slice(0, 8)}`
  const runArgs = [
    "--init",
    "--network",
    settings.network,
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--tmpfs",
    `/tmp:rw,nosuid,nodev,size=${settings.tmpSize}`,
    "--user",
    settings.user,
    "--cpus",
    String(settings.cpus),
    "--memory",
    settings.memory,
    "--memory-swap",
    settings.memory,
    "--pids-limit",
    String(settings.pids),
    "--mount",
    `type=bind,source=${root},target=${WORKSPACE}`,
    "-w",
    WORKSPACE,
    "-e",
    "HOME=/tmp",
    "--entrypoint",
    "sleep",
    settings.image,
    "infinity"
  ]
  const config = createHash("sha256")
    .update(JSON.stringify(runArgs))
    .digest("hex")
    .slice(0, 16)

  let ready: Promise<string> | null = null
  /** El contenedor listo (y la consola que tiene: bash o sh). */
  const ensure = () =>
    (ready ??= create().catch((error: unknown) => {
      ready = null
      throw error
    }))
  const create = async () => {
    const state = await docker(program, [
      "inspect",
      "-f",
      `{{.State.Running}} {{index .Config.Labels "${LABEL}.config"}}`,
      name
    ]).catch(() => "")
    const [running, hash] = state.trim().split(" ")
    if (running !== "true" || hash !== config) {
      if (state) await docker(program, ["rm", "-f", name]).catch(() => {})
      await docker(
        program,
        [
          "run",
          "-d",
          "--name",
          name,
          "--label",
          `${LABEL}=${settings.scope}`,
          "--label",
          `${LABEL}.config=${config}`,
          ...runArgs
        ],
        // La primera vez puede tener que bajar la imagen.
        300_000
      ).catch((error: Error) => {
        throw new Error(
          `No pude crear el contenedor de comandos: ${firstLine(error.message)}`
        )
      })
    }
    live.set(name, program)
    const found = await docker(program, [
      "exec",
      name,
      "sh",
      "-c",
      "command -v bash || echo sh"
    ]).catch(() => "sh")
    return found.trim().split("\n")[0] || "sh"
  }
  /** Se borra el contenedor; el próximo comando lo crea de nuevo. */
  const remove = async () => {
    ready = null
    live.delete(name)
    await docker(program, ["rm", "-f", name]).catch(() => {})
  }

  let shellProgram = "sh"
  const tokens = new WeakMap<ChildProcess, string>()
  const launcher: Launcher = {
    spawn(command, cwd) {
      const token = randomBytes(8).toString("hex")
      const child = spawn(
        /*turbopackIgnore: true*/ program,
        [
          "exec",
          "-w",
          cwd,
          ...ENV.flatMap((item) => ["-e", item]),
          name,
          "sh",
          "-c",
          // Su pid es el del grupo: matarlo es matar todo lo que arrancó.
          'mkdir -p /tmp/.mayo && echo $$ > "/tmp/.mayo/$0.pid" && exec "$1" -c "$2"',
          token,
          shellProgram,
          command
        ],
        { windowsHide: true }
      )
      tokens.set(child, token)
      return child
    },
    kill(child) {
      const token = tokens.get(child)
      const finished = () =>
        child.exitCode !== null || child.signalCode !== null
      void docker(program, [
        "exec",
        name,
        "sh",
        "-c",
        `p=$(cat /tmp/.mayo/${token}.pid) && kill -9 -$p; rm -f /tmp/.mayo/${token}.pid`
      ]).catch(() => {})
      // Si en unos segundos sigue vivo, se va el contenedor entero.
      setTimeout(() => {
        if (finished()) return
        child.kill("SIGKILL")
        void remove()
      }, 3000).unref()
    }
  }
  const pool = new BackgroundPool(launcher)

  // Sin uso un rato (y sin procesos en segundo plano), se borra.
  let active = 0
  let idle: NodeJS.Timeout | undefined
  const touch = () => {
    clearTimeout(idle)
    idle = setTimeout(() => {
      if (active === 0 && !pool.busy()) void remove()
    }, settings.idleMs)
    idle.unref()
  }

  const inside = (cwd: string) => {
    const relative = path.relative(root, path.resolve(cwd))
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(
        `Los comandos solo corren dentro de ${WORKSPACE} (tu carpeta).`
      )
    }
    return path.posix.join(WORKSPACE, ...relative.split(path.sep))
  }

  const run = async (command: string, cwd: string, timeoutMs?: number) => {
    const where = inside(cwd)
    active++
    try {
      for (let attempt = 0; ; attempt++) {
        shellProgram = await ensure()
        const result = await runWith(launcher, command, where, timeoutMs)
        // Alguien borró el contenedor: se crea de nuevo una vez.
        if (
          attempt === 0 &&
          result.exitCode !== 0 &&
          GONE.test(result.output)
        ) {
          ready = null
          continue
        }
        return result
      }
    } finally {
      active--
      touch()
    }
  }

  return {
    kind: "docker",
    dialect: "posix",
    name: () =>
      `bash en un contenedor Docker aislado (${settings.image}; tu carpeta es ${WORKSPACE}${settings.network === "none" ? "; sin red" : ""})`,
    hostPath(raw) {
      const normal = raw.replace(/\\/g, "/")
      if (normal !== WORKSPACE && !normal.startsWith(`${WORKSPACE}/`)) {
        return null
      }
      return path.join(root, ...normal.slice(WORKSPACE.length).split("/"))
    },
    run,
    async start(command, cwd) {
      const where = inside(cwd)
      shellProgram = await ensure()
      touch()
      return pool.start(command, where)
    },
    async read(id, waitMs) {
      touch()
      return pool.read(id, waitMs)
    },
    async stop(id) {
      return pool.stop(id)
    },
    list: () => pool.list(),
    async dispose() {
      clearTimeout(idle)
      pool.stopAll()
      await remove()
    }
  }
}

const LABEL = "mayo.sandbox"
const GONE = /No such container|is not running/i
// Lo único del entorno que entra: nada de la máquina ni de May-O.
const ENV = [
  "HOME=/tmp",
  "LANG=C.UTF-8",
  "NO_COLOR=1",
  "FORCE_COLOR=0",
  "GIT_TERMINAL_PROMPT=0",
  "npm_config_update_notifier=false"
]

/** Contenedores vivos de este proceso: se borran al salir. */
const live = new Map<string, string>()
process.once("exit", () => {
  const byProgram = new Map<string, string[]>()
  for (const [name, program] of live) {
    byProgram.set(program, [...(byProgram.get(program) ?? []), name])
  }
  for (const [program, names] of byProgram) {
    spawnSync(program, ["rm", "-f", ...names], {
      windowsHide: true,
      timeout: 15_000
    })
  }
})

function docker(program: string, argv: string[], timeout = 60_000) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      /*turbopackIgnore: true*/ program,
      argv,
      { windowsHide: true, timeout, maxBuffer: 10_000_000 },
      (error, stdout, stderr) =>
        error
          ? reject(
              Object.assign(new Error(stderr.trim() || error.message), {
                code: (error as NodeJS.ErrnoException).code
              })
            )
          : resolve(stdout)
    )
  })
}

/** El usuario de May-O si no es root; si no, 1000:1000 (sin privilegios). */
function defaultUser() {
  const uid = process.getuid?.()
  const gid = process.getgid?.()
  return uid && gid !== undefined ? `${uid}:${gid}` : "1000:1000"
}

function slug(text: string) {
  const clean = text.toLowerCase().replace(/[^a-z0-9_.-]+/g, "-")
  return clean.replace(/^[^a-z0-9]+/, "").slice(0, 60) || "x"
}

function firstLine(text: string) {
  return text.split("\n")[0].trim()
}
