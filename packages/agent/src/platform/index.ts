import { linux } from "./linux"
import { macos } from "./macos"
import type { PlatformAdapter, PlatformId } from "./types"
import { windows } from "./windows"

/*
 * El único lugar del motor que mira `process.platform` (salvo
 * `permissions/command-split.ts`, que corre en el navegador y no importa
 * nada). Las caras usan `detectPlatform()` para su `AgentHost.platform`.
 */

export type {
  KillResult,
  PlatformAdapter,
  PlatformId,
  ProcessInfo
} from "./types"

const ADAPTERS: Record<PlatformId, PlatformAdapter> = { windows, macos, linux }

/** El sistema de este equipo. */
export function detectPlatform(
  nodePlatform: NodeJS.Platform = process.platform
): PlatformId {
  if (nodePlatform === "win32") return "windows"
  if (nodePlatform === "darwin") return "macos"
  return "linux"
}

export function platformFor(id: PlatformId): PlatformAdapter {
  return ADAPTERS[id]
}

/** El adaptador de este equipo (la consola, la Papelera, los procesos, las rutas). */
export function currentPlatform(): PlatformAdapter {
  return ADAPTERS[detectPlatform()]
}
