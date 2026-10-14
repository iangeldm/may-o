import type { ChildProcess } from "node:child_process"

/*
 * Lo que cambia de un sistema a otro, en un solo lugar (AGENTS.md, regla 6):
 * la consola, la Papelera, los procesos y las rutas. El resto del motor pide
 * `currentPlatform()` y no vuelve a mirar `process.platform`.
 */

export type PlatformId = "windows" | "macos" | "linux"

export interface ProcessInfo {
  pid: number
  name: string
  memoryMb: number
  cpuPercent?: number
  cpuSeconds?: number
  title?: string
}

export interface KillResult {
  closed: string | undefined
  pid?: number
  count?: number
}

export interface PlatformAdapter {
  id: PlatformId
  shell: {
    /** El programa de la terminal (pwsh, powershell.exe, zsh, bash). */
    program(): string
    /** Los argumentos para correr una línea de comandos. */
    args(command: string): string[]
    /** El nombre para el prompt del modelo. */
    name(): string
    /** Cómo se escapan y parten los comandos (permisos). */
    dialect: "powershell" | "posix"
    /** Grupo de procesos propio, para matar el árbol entero. */
    detached: boolean
  }
  /** Mata el proceso y todos sus hijos (npm → node → …). */
  killTree(child: ChildProcess): void
  /** A la Papelera, nunca borrado permanente. */
  trash(target: string, isDirectory: boolean): Promise<void>
  processes: {
    list(
      sort: "cpu" | "memory",
      limit: number,
      filter?: string
    ): Promise<ProcessInfo[]>
    /** Lo que el sistema necesita para seguir vivo (en minúsculas, sin .exe). */
    critical: ReadonlySet<string>
    kill(target: { pid?: number; name?: string }): Promise<KillResult>
  }
  paths: {
    /** Cómo se escriben las rutas (path.win32 o path.posix). */
    flavor: "windows" | "posix"
    /** Windows y macOS no distinguen mayúsculas; Linux sí. */
    caseInsensitive: boolean
    /** C:\Windows (solo Windows): ahí el agente no escribe. */
    systemRoot(): string | undefined
    /** «Escritorio», «Descargas»… → su ruta real en este equipo. */
    knownFolders(home: string): Record<string, string>
  }
  /** Lo que solo este sistema sabe (versión, GPU, discos…), para sys_info. */
  systemDetails(): Promise<Record<string, unknown>>
}
