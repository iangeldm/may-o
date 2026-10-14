import { type ChildProcess, spawn } from "node:child_process"
import { AGENT_CONFIG } from "../../config"
import { currentPlatform } from "../../platform"

/*
 * La terminal del agente: la consola de cada sistema la da `platform/`
 * (PowerShell en Windows, zsh o bash como login en macOS y Linux). Salida en
 * UTF-8, recortada para el modelo, y el árbol de procesos se mata al pasar el
 * tiempo. Los procesos largos (un servidor de desarrollo) van aparte: se
 * arrancan, se leen y se paran por id.
 */

const LIMITS = AGENT_CONFIG.tools
const PLATFORM = currentPlatform()
const { shell } = PLATFORM

/** El nombre de la consola para el prompt del modelo. */
export function shellName(): string {
  return shell.name()
}

export interface CommandResult {
  command: string
  cwd: string
  exitCode: number | null
  output: string
  timedOut: boolean
  truncated: boolean
  ms: number
}

/**
 * Cómo se arranca y se mata un comando: la consola de este equipo o un
 * contenedor (`docker.ts`). Lo demás (salida, recorte, tiempo, segundo
 * plano) es igual para los dos.
 */
export interface Launcher {
  spawn(command: string, cwd: string): ChildProcess
  /** Mata el comando y todo lo que arrancó. */
  kill(child: ChildProcess): void
}

/** La consola de este equipo, sin claves en el entorno. */
export const localLauncher: Launcher = {
  spawn: (command, cwd) =>
    spawn(/*turbopackIgnore: true*/ shell.program(), shell.args(command), {
      cwd,
      windowsHide: true,
      detached: shell.detached,
      env: { ...cleanEnv(), FORCE_COLOR: "0", NO_COLOR: "1" }
    }),
  kill: (child) => PLATFORM.killTree(child)
}

/** Corre un comando hasta que termina o se le acaba el tiempo (y se mata). */
export function runWith(
  launcher: Launcher,
  command: string,
  cwd: string,
  timeoutMs: number = LIMITS.shellTimeoutMs
): Promise<CommandResult> {
  const started = Date.now()
  const limit = Math.min(Math.max(timeoutMs, 1000), LIMITS.shellMaxMs)
  return new Promise((resolve) => {
    let output = ""
    let timedOut = false
    const child = launcher.spawn(command, cwd)
    const add = (chunk: Buffer) => {
      // Se guarda un poco más del tope para poder avisar que se recortó.
      if (output.length < LIMITS.maxOutputChars * 2)
        output += chunk.toString("utf8")
    }
    child.stdout?.on("data", add)
    child.stderr?.on("data", add)
    const timer = setTimeout(() => {
      timedOut = true
      launcher.kill(child)
    }, limit)
    child.on("close", (code) => {
      clearTimeout(timer)
      const { text, truncated } = trim(stripAnsi(output))
      resolve({
        command,
        cwd,
        exitCode: code,
        output: text,
        timedOut,
        truncated,
        ms: Date.now() - started
      })
    })
    child.on("error", (error) => {
      clearTimeout(timer)
      resolve({
        command,
        cwd,
        exitCode: null,
        output: error.message,
        timedOut: false,
        truncated: false,
        ms: Date.now() - started
      })
    })
  })
}

export function runCommand(
  command: string,
  cwd: string,
  timeoutMs: number = LIMITS.shellTimeoutMs
): Promise<CommandResult> {
  return runWith(localLauncher, command, cwd, timeoutMs)
}

// --- Procesos en segundo plano ------------------------------------------------

interface Background {
  id: string
  command: string
  cwd: string
  child: ChildProcess
  output: string
  read: number
  exitCode: number | null
  running: boolean
}

/** Los procesos largos de una consola (un servidor de desarrollo), por id. */
export class BackgroundPool {
  private readonly items = new Map<string, Background>()
  private nextId = 1
  private readonly launcher: Launcher

  constructor(launcher: Launcher) {
    this.launcher = launcher
  }

  start(command: string, cwd: string) {
    const running = [...this.items.values()].filter((item) => item.running)
    if (running.length >= LIMITS.maxBackground) {
      throw new Error(
        `Ya hay ${running.length} procesos corriendo: detén alguno (sh_stop).`
      )
    }
    const id = `bg${this.nextId++}`
    const child = this.launcher.spawn(command, cwd)
    const entry: Background = {
      id,
      command,
      cwd,
      child,
      output: "",
      read: 0,
      exitCode: null,
      running: true
    }
    const add = (chunk: Buffer) => {
      entry.output += stripAnsi(chunk.toString("utf8"))
      // Solo lo último: un servidor escribe sin parar.
      const keep = LIMITS.maxOutputChars * 2
      if (entry.output.length > keep) {
        const cut = entry.output.length - keep
        entry.output = entry.output.slice(cut)
        entry.read = Math.max(0, entry.read - cut)
      }
    }
    child.stdout?.on("data", add)
    child.stderr?.on("data", add)
    child.on("close", (code) => {
      entry.running = false
      entry.exitCode = code
    })
    child.on("error", (error) => {
      entry.output += error.message
      entry.running = false
    })
    this.items.set(id, entry)
    return { id, command, cwd }
  }

  /** Lo nuevo que escribió desde la última lectura (y si sigue corriendo). */
  async read(id: string, waitMs = 1500) {
    const entry = this.get(id)
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(waitMs, 15_000))
    )
    const fresh = entry.output.slice(entry.read)
    entry.read = entry.output.length
    const { text, truncated } = trim(fresh)
    return {
      id,
      command: entry.command,
      running: entry.running,
      exitCode: entry.exitCode,
      output: text,
      truncated
    }
  }

  stop(id: string) {
    const entry = this.get(id)
    if (entry.running) this.launcher.kill(entry.child)
    return { id, stopped: true }
  }

  list() {
    return [...this.items.values()].map((item) => ({
      id: item.id,
      command: item.command,
      running: item.running,
      exitCode: item.exitCode
    }))
  }

  /** ¿Queda alguno corriendo? */
  busy() {
    return [...this.items.values()].some((item) => item.running)
  }

  stopAll() {
    for (const item of this.items.values()) {
      if (item.running) this.launcher.kill(item.child)
    }
  }

  private get(id: string) {
    const entry = this.items.get(id)
    if (!entry) throw new Error(`No hay un proceso «${id}».`)
    return entry
  }
}

const local = new BackgroundPool(localLauncher)

export const startBackground = (command: string, cwd: string) =>
  local.start(command, cwd)
export const readBackground = (id: string, waitMs = 1500) =>
  local.read(id, waitMs)
export const stopBackground = (id: string) => local.stop(id)
export const listBackground = () => local.list()

// Al cerrar May-O no quedan procesos huérfanos.
process.once("exit", () => local.stopAll())

/** Lo primero y lo último de una salida larga (el medio casi nunca importa). */
export function trim(text: string, max: number = LIMITS.maxOutputChars) {
  if (text.length <= max) return { text, truncated: false }
  const head = Math.floor(max * 0.4)
  const tail = max - head
  return {
    text: `${text.slice(0, head)}\n\n… (${text.length - max} caracteres omitidos) …\n\n${text.slice(-tail)}`,
    truncated: true
  }
}

export function stripAnsi(text: string) {
  // eslint-disable-next-line no-control-regex -- los códigos ANSI empiezan con ESC
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "")
}

// Lo que parece una credencial no pasa a los comandos (idea de hermes, build_subprocess_env).
const SECRET_ENV =
  /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|COOKIE|SESSION|SUPABASE|_AUTH|AUTH_)/i
const KEEP_ENV = new Set(["PATH", "PATHEXT", "SSH_AUTH_SOCK"])

/** Las variables de entorno del proceso, sin claves ni tokens. */
export function cleanEnv(): NodeJS.ProcessEnv {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" &&
        (KEEP_ENV.has(entry[0].toUpperCase()) || !SECRET_ENV.test(entry[0])) &&
        !/^GIT_CONFIG_/i.test(entry[0])
    )
  ) as NodeJS.ProcessEnv
  /*
   * `core.fsmonitor` de un .git/config ajeno corre un programa con cada
   * `git status` (que pasa como solo lectura). Lo apagamos para el agente;
   * el resto de la configuración de la persona sigue igual.
   */
  env.GIT_CONFIG_COUNT = "1"
  env.GIT_CONFIG_KEY_0 = "core.fsmonitor"
  env.GIT_CONFIG_VALUE_0 = "false"
  // Ningún comando se queda esperando una contraseña o un editor.
  env.GIT_TERMINAL_PROMPT = "0"
  env.GIT_EDITOR = env.GIT_EDITOR ?? "true"
  return env
}
