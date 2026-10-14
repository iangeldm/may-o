import { Platform } from "react-native"
import * as SecureStore from "expo-secure-store"
import type { RemoteCredential } from "../types"

/*
 * Tu servidor guardado en el teléfono: dirección, nombre y token juntos en
 * expo-secure-store (Llavero en iOS, Keystore en Android). En la web no hay
 * dónde cifrarlo: ahí no se ofrece. La revisión es la misma del escritorio
 * (may-o-desktop/src/libs/remote-instance.ts).
 */

const KEY = "may-o.remote-instance"
const TOKEN = /^mayo_[A-Za-z0-9_-]{16,200}$/

/** ¿Este teléfono puede guardar el token cifrado? */
export const CAN_STORE_REMOTE =
  Platform.OS === "ios" || Platform.OS === "android"

let cached: RemoteCredential | null | undefined

/** La instancia guardada, o `null`. */
export async function readRemote(): Promise<RemoteCredential | null> {
  if (cached !== undefined) return cached
  if (!CAN_STORE_REMOTE) return (cached = null)
  const raw = await SecureStore.getItemAsync(KEY).catch(() => null)
  try {
    const data = raw ? (JSON.parse(raw) as RemoteCredential) : null
    cached = data?.url && data.token ? data : null
  } catch {
    cached = null
  }
  return cached
}

/** Revisa y guarda (sin token nuevo, se queda el guardado). */
export async function saveRemote(input: {
  url: string
  token?: string
  name?: string
}): Promise<{ error?: string }> {
  if (!CAN_STORE_REMOTE) {
    return {
      error:
        "Aquí no hay dónde guardar el token cifrado: usa la app del teléfono."
    }
  }
  const saved = await readRemote()
  const url = normalizeRemoteUrl(input.url)
  if (!url) {
    return {
      error:
        "Escribe la dirección de tu servidor, p. ej. https://mayo.tudominio.com"
    }
  }
  const token = (input.token ?? "").trim()
  if (!token && !saved) return { error: "Pega el token de tu servidor." }
  if (token && !TOKEN.test(token)) {
    return {
      error:
        "El token empieza con mayo_ (te lo da `mayo users add` o `mayo users token`)."
    }
  }
  const next: RemoteCredential = {
    url,
    token: token || saved!.token,
    name: (input.name ?? "").trim().slice(0, 60) || new URL(url).host
  }
  await SecureStore.setItemAsync(KEY, JSON.stringify(next))
  cached = next
  return {}
}

export async function removeRemote(): Promise<void> {
  cached = null
  if (CAN_STORE_REMOTE) await SecureStore.deleteItemAsync(KEY).catch(() => {})
}

/** «https://x.com/v1/» → «https://x.com»; `null` si no es http(s). */
export function normalizeRemoteUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text || text.length > 500) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (url.username || url.password || url.search || url.hash) return null
  const pathname = url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "")
  return `${url.protocol}//${url.host}${pathname}`
}
