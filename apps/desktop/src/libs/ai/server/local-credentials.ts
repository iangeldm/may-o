import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import type { LocalCredential } from "@/libs/ai/local-providers"
import { userDataDir } from "@/libs/user-data"

/*
 * Las claves de este equipo, desde el servidor local: Electron las tiene
 * cifradas (electron/local-keys.ts) y las entrega por su puente en 127.0.0.1
 * con el token de <userData>/key-bridge.json. Se guardan unos segundos en
 * memoria para no preguntar en cada paso del agente.
 */

const CACHE_MS = 5000
const TIMEOUT_MS = 2000

let cached: { at: number; keys: LocalCredential[] } | null = null

/** Las claves del equipo (vacío si Electron no está o no hay ninguna). */
export async function readLocalCredentials(): Promise<LocalCredential[]> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.keys
  const keys = await fetchKeys().catch(() => [])
  cached = { at: Date.now(), keys }
  return keys
}

/** Olvida lo guardado en memoria (tras guardar o quitar una clave). */
export function forgetLocalCredentials() {
  cached = null
}

async function fetchKeys(): Promise<LocalCredential[]> {
  const data = await readKeyBridge("/keys")
  return Array.isArray(data) ? (data as LocalCredential[]) : []
}

/**
 * Una ruta del puente de Electron (`/keys`, `/remote`); `null` si Electron no
 * está o no responde.
 */
export async function readKeyBridge(route: string): Promise<unknown> {
  const file = path.join(userDataDir(), "key-bridge.json")
  if (!existsSync(file)) return null
  const { port, token } = JSON.parse(readFileSync(file, "utf8")) as {
    port?: number
    token?: string
  }
  if (!port || !token) return null
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!response.ok) return null
  return (await response.json()) as unknown
}
