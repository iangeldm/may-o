import { spawnSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from "node:fs"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"
import { currentPlatform } from "@may-o/agent"
import { accessToken, api, readSession } from "./account"
import {
  activeProfile,
  apiUrl,
  dataDir,
  globalInstructionsFile,
  mayoHome,
  readConfig
} from "./config"
import { listLocalModels, localBaseUrl, resolveModel } from "./models"
import { findProvider, parseModelId } from "./providers"
import { keyringProblem, providerKeySource } from "./secrets"
import { checkSandbox, describeSandbox } from "./server/sandbox"
import { listUsers } from "./server/users"

/*
 * `mayo doctor`: qué está bien y qué falta, con qué hacer en cada caso.
 * Nunca muestra claves ni tokens.
 */

export interface Check {
  name: string
  status: "ok" | "warn" | "fail"
  detail: string
}

const MIN_NODE = [22, 13]

export async function runDoctor(): Promise<Check[]> {
  const config = readConfig()
  const checks: Check[] = []
  const add = (name: string, status: Check["status"], detail: string) =>
    checks.push({ name, status, detail })

  // 1. Node y SQLite (el motor guarda todo en node:sqlite).
  const [major, minor] = process.versions.node.split(".").map(Number)
  const nodeOk =
    major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1])
  try {
    await import("node:sqlite")
    add(
      "Node",
      nodeOk ? "ok" : "fail",
      nodeOk
        ? `v${process.versions.node} con SQLite`
        : `v${process.versions.node}: necesitas ${MIN_NODE.join(".")} o más.`
    )
  } catch {
    add(
      "Node",
      "fail",
      `v${process.versions.node} sin node:sqlite: actualiza Node.`
    )
  }

  // 2. La carpeta de datos.
  try {
    mkdirSync(dataDir(), { recursive: true })
    const probe = path.join(dataDir(), ".probe")
    writeFileSync(probe, "ok")
    rmSync(probe)
    const profile = activeProfile()
    add("Datos", "ok", `${mayoHome()}${profile ? ` (perfil ${profile})` : ""}`)
  } catch (error) {
    add(
      "Datos",
      "fail",
      `No puedo escribir en ${mayoHome()}: ${(error as Error).message}`
    )
  }

  // 3. El llavero (claves y sesión).
  const ring = await keyringProblem()
  add(
    "Llavero",
    ring ? "warn" : "ok",
    ring
      ? `${ring} Las claves solo pueden venir de variables de entorno.`
      : "Claves y sesión en el llavero del sistema."
  )

  // 4. El modelo y su clave o servidor.
  if (!config.model) {
    add(
      "Modelo",
      "warn",
      "No hay modelo elegido: abre `mayo` y conecta uno (/providers)."
    )
  } else {
    const { source, modelId } = parseModelId(config.model)
    const provider = findProvider(source)
    if (provider?.kind === "local") {
      const baseUrl = localBaseUrl(source, config)
      const models = await listLocalModels(baseUrl)
      if (models.length === 0) {
        add(
          "Modelo",
          "fail",
          `${provider.name} no responde en ${baseUrl}. ¿Está abierto?`
        )
      } else {
        add(
          "Modelo",
          models.includes(modelId) ? "ok" : "warn",
          models.includes(modelId)
            ? `${config.model} en ${baseUrl}`
            : `${provider.name} responde pero no tiene «${modelId}». Tiene: ${models.slice(0, 5).join(", ")}`
        )
      }
    } else {
      const keySource = provider ? await providerKeySource(source) : null
      const resolved = await resolveModel(config.model, config)
      if ("error" in resolved) add("Modelo", "fail", resolved.error)
      else
        add(
          "Modelo",
          "ok",
          `${config.model} (${resolved.direct ? `clave de ${keySource === "env" ? "variable de entorno" : "el llavero"}` : "por tu cuenta de May-O"})`
        )
    }
  }
  if (config.auxModel) {
    const aux = await resolveModel(config.auxModel, config)
    add(
      "Modelo auxiliar",
      "error" in aux ? "warn" : "ok",
      "error" in aux ? `${aux.error} (se usa el principal)` : config.auxModel
    )
  }

  // 5. La cuenta de May-O (opcional).
  if (await readSession()) {
    try {
      if (!(await accessToken())) throw new Error("La sesión venció.")
      const profile = await api<{ fullName?: string; email?: string }>(
        "/profile"
      )
      add(
        "Cuenta",
        "ok",
        `Entraste como ${profile.fullName ?? profile.email ?? "tú"}.`
      )
    } catch (error) {
      add("Cuenta", "warn", `${(error as Error).message} Corre \`mayo login\`.`)
    }
  } else {
    add(
      "Cuenta",
      "ok",
      "Sin sesión (opcional: `mayo login` para usar los modelos de tu cuenta)."
    )
  }
  const health = await fetch(`${apiUrl(config)}/api/health`, {
    signal: AbortSignal.timeout(5000)
  }).catch(() => null)
  add(
    "May-O Server",
    health?.ok ? "ok" : "warn",
    health?.ok
      ? apiUrl(config)
      : `${apiUrl(config)} no responde (solo hace falta con la cuenta).`
  )

  // 6. La consola, git y la Papelera.
  const platform = currentPlatform()
  const shell = platform.shell.program()
  const echo = spawnSync(shell, platform.shell.args("echo ok"), {
    encoding: "utf8",
    timeout: 15_000,
    windowsHide: true
  })
  add(
    "Consola",
    echo.stdout?.includes("ok") ? "ok" : "fail",
    echo.stdout?.includes("ok")
      ? platform.shell.name()
      : `${shell} no corre: ${echo.error?.message ?? echo.stderr}`
  )
  const git = spawnSync("git", ["--version"], {
    encoding: "utf8",
    windowsHide: true
  })
  add(
    "git",
    git.status === 0 ? "ok" : "warn",
    git.status === 0
      ? git.stdout.trim()
      : "No está: Deshacer con fotos del repo no funcionará."
  )
  if (platform.id === "linux") {
    const gio = spawnSync("gio", ["--version"], { encoding: "utf8" })
    add(
      "Papelera",
      "ok",
      gio.status === 0 ? "gio trash" : "Papelera de freedesktop (sin gio)"
    )
  }

  // 7. Los comandos de las invitadas de `mayo serve` (los tuyos usan la consola de arriba).
  const sandbox = await checkSandbox(config)
  const hasGuests = listUsers().some((user) => user.role !== "admin")
  add(
    "Sandbox",
    sandbox.backend === "docker" || sandbox.backend === "off" || !hasGuests
      ? "ok"
      : "warn",
    sandbox.backend === "unavailable" && !hasGuests
      ? `${describeSandbox(sandbox)} (solo importa con invitadas en \`mayo serve\`)`
      : describeSandbox(sandbox)
  )

  // 8. Instrucciones para todo.
  add(
    "Instrucciones",
    "ok",
    existsSync(globalInstructionsFile())
      ? globalInstructionsFile()
      : `Ninguna (opcional: ${globalInstructionsFile()})`
  )
  return checks
}

const MARK = { ok: "✓", warn: "!", fail: "✗" }

export function formatChecks(checks: Check[]): string {
  const width = Math.max(...checks.map((check) => check.name.length))
  return checks
    .map(
      (check) =>
        `${MARK[check.status]} ${check.name.padEnd(width)}  ${check.detail}`
    )
    .join("\n")
}

/**
 * `mayo doctor --fix`: arregla lo seguro (carpetas, permisos, archivos que
 * no se pueden leer, el diario de SQLite) y dice lo que hay que mirar a mano.
 * Nunca borra conversaciones: lo roto se renombra.
 */
export function fixInstall(): string[] {
  const done: string[] = []
  const home = mayoHome()
  for (const dir of [home, dataDir(), path.join(home, "logs")]) {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
      done.push(`✓ Creé ${dir}`)
    }
  }
  // Un JSON que no se lee hace que todo parezca vacío: se aparta y se avisa.
  for (const file of [
    path.join(home, "config.json"),
    path.join(dataDir(), "models-cache.json")
  ]) {
    if (!existsSync(file)) continue
    try {
      JSON.parse(readFileSync(file, "utf8"))
    } catch {
      const aside = `${file}.roto`
      renameSync(file, aside)
      done.push(
        `✓ ${path.basename(file)} no se podía leer: lo aparté en ${aside}`
      )
    }
  }
  if (currentPlatform().id !== "windows") {
    for (const file of [
      path.join(home, "server", "users.json"),
      path.join(home, "server", "master.key")
    ]) {
      if (existsSync(file) && (statSync(file).mode & 0o077) !== 0) {
        chmodSync(file, 0o600)
        done.push(`✓ ${path.basename(file)} ahora solo lo lees tú (600)`)
      }
    }
  }
  for (const file of databases(home)) {
    try {
      const db = new DatabaseSync(file)
      try {
        const [row] = db.prepare("pragma quick_check").all() as {
          quick_check?: string
        }[]
        if (row?.quick_check !== "ok") {
          done.push(
            `! ${file} tiene daños (${row?.quick_check ?? "?"}): vuelve a un respaldo con mayo restore`
          )
          continue
        }
        db.exec("pragma wal_checkpoint(truncate)")
      } finally {
        db.close()
      }
    } catch (error) {
      done.push(`! ${file} no abre: ${(error as Error).message}`)
    }
  }
  return done.length ? done : ["Nada que arreglar."]
}

function databases(dir: string, depth = 0): string[] {
  if (depth > 4 || !existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "backups") return []
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return databases(full, depth + 1)
    return entry.isFile() && entry.name.endsWith(".db") ? [full] : []
  })
}
