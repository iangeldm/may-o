import {
  type ChildProcess,
  execFile,
  spawn,
  spawnSync
} from "node:child_process"
import { SITE } from "@/config/site"

/*
 * La terminal del agente. En Windows, PowerShell (pwsh 7 si está instalado,
 * si no Windows PowerShell); en macOS y Linux, la consola de la persona (zsh
 * o bash) como login, para que vea el mismo PATH (Homebrew, nvm…). Salida en
 * UTF-8, recortada para el modelo, y el árbol de procesos se mata al pasar el
 * tiempo. Los procesos largos (un servidor de desarrollo) van aparte: se
 * arrancan, se leen y se paran por id.
 */

const LIMITS = SITE.ai.work
const WINDOWS = process.platform === "win32"
const UTF8 =
  "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;$OutputEncoding=[System.Text.Encoding]::UTF8;$ProgressPreference='SilentlyContinue';"

let shell: string | null = null

/** pwsh si está; si no, powershell.exe (viene con Windows). En POSIX, $SHELL si es zsh o bash. */
function program() {
  if (shell) return shell
  if (WINDOWS) {
    const found = spawnSync("where.exe", ["pwsh"], { windowsHide: true })
    shell = found.status === 0 ? "pwsh" : "powershell.exe"
  } else {
    const own = process.env.SHELL ?? ""
    shell = /\/(zsh|bash)$/.test(own)
      ? own
      : process.platform === "darwin"
        ? "/bin/zsh"
        : "/bin/bash"
  }
  return shell
}

function args(command: string) {
  if (!WINDOWS) return ["-lc", command]
  return [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-Command",
    UTF8 + command
  ]
}

/** El nombre de la consola para el prompt del modelo. */
export function shellName(): string {
  const name = program().split(/[\\/]/).pop() ?? ""
  return WINDOWS ? `PowerShell (${name.replace(/\.exe$/, "")})` : name
}

interface CommandResult {
  command: string
  cwd: string
  exitCode: number | null
  output: string
  timedOut: boolean
  truncated: boolean
  ms: number
}

export function runCommand(
  command: string,
  cwd: string,
  timeoutMs: number = LIMITS.shellTimeoutMs
): Promise<CommandResult> {
  const started = Date.now()
  const limit = Math.min(Math.max(timeoutMs, 1000), LIMITS.shellMaxMs)
  return new Promise((resolve) => {
    let output = ""
    let timedOut = false
    const child = spawn(/*turbopackIgnore: true*/ program(), args(command), {
      cwd,
      windowsHide: true,
      detached: !WINDOWS,
      env: { ...cleanEnv(), FORCE_COLOR: "0", NO_COLOR: "1" }
    })
    const add = (chunk: Buffer) => {
      // Se guarda un poco más del tope para poder avisar que se recortó.
      if (output.length < LIMITS.maxOutputChars * 2)
        output += chunk.toString("utf8")
    }
    child.stdout.on("data", add)
    child.stderr.on("data", add)
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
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

/** Corre un script y devuelve su salida (para sys_info y la Papelera). */
export function runScript(script: string, env: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    if (!WINDOWS) {
      reject(new Error("Los scripts de PowerShell solo corren en Windows."))
      return
    }
    execFile(
      /*turbopackIgnore: true*/
      program(),
      args(script),
      {
        windowsHide: true,
        timeout: 30_000,
        maxBuffer: 10_000_000,
        env: { ...process.env, ...env }
      },
      (error, stdout, stderr) =>
        error
          ? reject(new Error(stderr.trim() || error.message))
          : resolve(stdout)
    )
  })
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

const background = new Map<string, Background>()
let nextId = 1

export function startBackground(command: string, cwd: string) {
  const running = [...background.values()].filter((item) => item.running)
  if (running.length >= LIMITS.maxBackground) {
    throw new Error(
      `Ya hay ${running.length} procesos corriendo: detén alguno (sh_stop).`
    )
  }
  const id = `bg${nextId++}`
  const child = spawn(/*turbopackIgnore: true*/ program(), args(command), {
    cwd,
    windowsHide: true,
    detached: !WINDOWS,
    env: { ...cleanEnv(), FORCE_COLOR: "0", NO_COLOR: "1" }
  })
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
  background.set(id, entry)
  return { id, command, cwd }
}

/** Lo nuevo que escribió desde la última lectura (y si sigue corriendo). */
export async function readBackground(id: string, waitMs = 1500) {
  const entry = background.get(id)
  if (!entry) throw new Error(`No hay un proceso «${id}».`)
  await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 15_000)))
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

export function stopBackground(id: string) {
  const entry = background.get(id)
  if (!entry) throw new Error(`No hay un proceso «${id}».`)
  if (entry.running) killTree(entry.child)
  return { id, stopped: true }
}

export function listBackground() {
  return [...background.values()].map((item) => ({
    id: item.id,
    command: item.command,
    running: item.running,
    exitCode: item.exitCode
  }))
}

// Al cerrar May-O no quedan procesos huérfanos.
process.once("exit", () => {
  for (const item of background.values()) if (item.running) killTree(item.child)
})

function killTree(child: ChildProcess) {
  if (!child.pid) return
  if (!WINDOWS) {
    // `detached` le dio su propio grupo: se mata el grupo entero (npm → node → …).
    try {
      process.kill(-child.pid, "SIGKILL")
    } catch {
      child.kill("SIGKILL")
    }
    return
  }
  spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)], {
    windowsHide: true
  })
}

/** Corre un programa sin consola (macOS/Linux: ps, osascript, gio) y devuelve su salida. */
export function runProgram(
  file: string,
  argv: string[],
  env: Record<string, string> = {}
) {
  return new Promise<string>((resolve, reject) => {
    execFile(
      /*turbopackIgnore: true*/ file,
      argv,
      {
        timeout: 30_000,
        maxBuffer: 10_000_000,
        env: { ...process.env, ...env }
      },
      (error, stdout, stderr) =>
        error
          ? reject(new Error(stderr.trim() || error.message))
          : resolve(stdout)
    )
  })
}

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

function stripAnsi(text: string) {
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
