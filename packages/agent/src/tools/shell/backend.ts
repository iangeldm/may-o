import type { Dialect } from "../../permissions/command-split"
import { currentPlatform } from "../../platform"
import {
  type CommandResult,
  listBackground,
  readBackground,
  runCommand,
  startBackground,
  stopBackground
} from "./shell"

/*
 * Dónde corren los comandos de sh_*: en este equipo (lo de siempre) o en un
 * contenedor aislado (`docker.ts`, para las personas invitadas de `mayo
 * serve` o el escritorio si se elige). Las herramientas no saben cuál es:
 * piden a `AgentHost.shell` y listo.
 */

export type ShellKind = "local" | "docker"

export interface ShellBackend {
  kind: ShellKind
  /** Cómo se parten y clasifican los comandos (permisos). */
  dialect: Dialect
  /** La consola para el modelo y para `mayo doctor`. */
  name(): string
  /**
   * Una ruta como la ve la consola (`/workspace/src` en el contenedor) → la
   * ruta real en este equipo; `null` si no es de la consola.
   */
  hostPath?(raw: string): string | null
  run(command: string, cwd: string, timeoutMs?: number): Promise<CommandResult>
  start(
    command: string,
    cwd: string
  ): Promise<{ id: string; command: string; cwd: string }>
  read(
    id: string,
    waitMs?: number
  ): Promise<{
    id: string
    command: string
    running: boolean
    exitCode: number | null
    output: string
    truncated: boolean
  }>
  stop(id: string): Promise<{ id: string; stopped: boolean }>
  list(): {
    id: string
    command: string
    running: boolean
    exitCode: number | null
  }[]
  /** Para todo y suelta lo que tenga (el contenedor). */
  dispose(): Promise<void>
}

/** La consola de este equipo (PowerShell, zsh o bash, según `platform/`). */
export function localShell(): ShellBackend {
  const { shell } = currentPlatform()
  return {
    kind: "local",
    dialect: shell.dialect,
    name: () => shell.name(),
    run: runCommand,
    start: async (command, cwd) => startBackground(command, cwd),
    read: readBackground,
    stop: async (id) => stopBackground(id),
    list: listBackground,
    // Los procesos de la consola local se paran al salir (shell.ts).
    dispose: async () => {}
  }
}
