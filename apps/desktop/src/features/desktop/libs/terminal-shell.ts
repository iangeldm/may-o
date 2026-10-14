/*
 * La terminal integrada de Work (electron/terminals.ts): qué consola abrir en
 * cada sistema, con qué entorno, y cuánto de su salida se guarda para volver
 * a mostrarla al reabrir el panel. Sin Electron ni Node: se prueba sola.
 */

export interface TerminalShell {
  file: string
  args: string[]
  /** Lo que dice la pestaña. */
  name: string
}

/**
 * Windows: PowerShell 7 si está, si no Windows PowerShell. macOS y Linux: la
 * consola de la persona (`$SHELL`) como login, para que cargue su perfil.
 */
export function terminalShell(
  platform: string,
  env: Record<string, string | undefined>,
  exists: (file: string) => boolean
): TerminalShell {
  if (platform === "win32") {
    const pwsh = (env.PATH ?? env.Path ?? "")
      .split(";")
      .filter(Boolean)
      .map((dir) => `${dir.replace(/[\\/]+$/, "")}\\pwsh.exe`)
      .find(exists)
    if (pwsh) return { file: pwsh, args: ["-NoLogo"], name: "pwsh" }
    const root = env.SystemRoot ?? "C:\\Windows"
    return {
      file: `${root}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
      args: ["-NoLogo"],
      name: "powershell"
    }
  }
  const fallback = platform === "darwin" ? "/bin/zsh" : "/bin/bash"
  const file = env.SHELL && exists(env.SHELL) ? env.SHELL : fallback
  return { file, args: ["-l"], name: file.split("/").pop() ?? "shell" }
}

/**
 * El entorno de la persona (es su terminal, no la del agente), sin lo que
 * Electron y el servidor local ponen para sí mismos.
 */
export function terminalEnv(
  env: Record<string, string | undefined>
): Record<string, string> {
  const clean = Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" &&
        !/^(ELECTRON_|MAYO_USER_DATA$|NEXT_|__NEXT|CHROME_)/i.test(entry[0])
    )
  )
  return {
    ...clean,
    TERM: "xterm-256color",
    COLORTERM: "truecolor",
    TERM_PROGRAM: "May-O"
  }
}

/** Lo último que escribió una terminal (para reconectar), con tope. */
export class OutputBuffer {
  private chunks: string[] = []
  private size = 0

  constructor(private max = 200_000) {}

  push(data: string) {
    this.chunks.push(data)
    this.size += data.length
    while (this.size > this.max && this.chunks.length > 1) {
      this.size -= this.chunks.shift()?.length ?? 0
    }
    // Un solo pedazo enorme: se queda con su final.
    if (this.size > this.max) {
      const only = (this.chunks[0] ?? "").slice(-this.max)
      this.chunks = [only]
      this.size = only.length
    }
  }

  text() {
    return this.chunks.join("")
  }
}

/** Columnas y filas razonables (xterm a veces mide 0 antes de pintarse). */
export function clampSize(cols: unknown, rows: unknown) {
  const pick = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(Math.max(Math.round(value), min), max)
      : fallback
  return { cols: pick(cols, 2, 500, 80), rows: pick(rows, 1, 200, 24) }
}
