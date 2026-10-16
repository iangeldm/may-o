import { localShell, redact } from "@may-o/agent"

/*
 * `!comando` en la TUI: corre en la carpeta con la consola de este equipo
 * (la misma de sh_run) sin pasar por el modelo ni pedir permiso (lo
 * escribiste tú). El resultado se muestra y se adjunta al siguiente mensaje
 * que envíes; si no envías nada, no gasta tokens.
 */

export interface ShellRun {
  id: string
  command: string
  exitCode: number | null
  output: string
  timedOut: boolean
  ms: number
}

const TIMEOUT_MS = 120_000
/** Lo que se adjunta al modelo de cada comando (la salida completa se ve). */
const ATTACH_CHARS = 20_000

let counter = 0

export async function runShell(
  command: string,
  folder: string,
  timeoutMs = TIMEOUT_MS
): Promise<ShellRun> {
  const result = await localShell().run(command, folder, timeoutMs)
  return {
    id: `sh${++counter}`,
    command,
    exitCode: result.exitCode,
    output: result.output,
    timedOut: result.timedOut,
    ms: result.ms
  }
}

/** Los comandos como contexto para el modelo (sin secretos que se vean). */
export function shellContext(runs: ShellRun[]): string {
  return runs
    .map((run) => {
      const output =
        run.output.length > ATTACH_CHARS
          ? `…${run.output.slice(-ATTACH_CHARS)}`
          : run.output
      const code = run.timedOut ? "tiempo agotado" : String(run.exitCode ?? "?")
      return `<terminal comando="${run.command.replace(/"/g, "'")}" código="${code}">\n${redact(output.trimEnd())}\n</terminal>`
    })
    .join("\n\n")
}
