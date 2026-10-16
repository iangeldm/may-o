import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import type { HubVerdict } from "./audit"
import type { HubOrigin } from "./source"

/*
 * El candado del hub: <dataDir>/skills/.hub.json. Aparte de hub.ts para que
 * local-skills.ts lo lea sin importar el resto del hub.
 */

export interface HubEntry {
  name: string
  origin: HubOrigin
  installedAt: string
  updatedAt: string
  license?: string
  verdict: HubVerdict
  /** La persona confirmó una skill con «precaución». */
  accepted?: boolean
  /** sha256 de cada archivo, como se bajó. */
  files: Record<string, string>
}

export type HubLock = Record<string, HubEntry>

export function hubLockFile(dataDir: string) {
  return path.join(dataDir, "skills", ".hub.json")
}

/** El candado ({} si no hay o está roto). */
export function readHubLock(dataDir: string): HubLock {
  try {
    const parsed = JSON.parse(
      readFileSync(hubLockFile(dataDir), "utf8")
    ) as unknown
    return parsed && typeof parsed === "object" ? (parsed as HubLock) : {}
  } catch {
    return {}
  }
}

export function writeHubLock(dataDir: string, lock: HubLock) {
  mkdirSync(path.dirname(hubLockFile(dataDir)), { recursive: true })
  writeFileSync(hubLockFile(dataDir), JSON.stringify(lock, null, 1), "utf8")
}
