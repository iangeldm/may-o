import AsyncStorage from "@react-native-async-storage/async-storage"
import { readApiUrl } from "@/libs/api/create-api"

/*
 * La sesión de la app: la da May-O Server (`/api/auth/*`) y aquí solo se
 * guarda en el teléfono. `accessToken` va como Bearer en cada petición; cuando
 * vence, se pide otro con `refreshToken`. Quien quiera enterarse de los
 * cambios (el marco, para mandar a entrar o al chat) usa `onSessionChange`.
 */

/** Lo que devuelve May-O Server al iniciar sesión o renovarla. */
export interface AuthSession {
  accessToken: string
  refreshToken: string
  /** Segundos (Unix). */
  expiresAt: number
  user: { id: string; email: string }
}

const KEY = "may-o:session"
// Se renueva un minuto antes de vencer.
const MARGIN_SECONDS = 60

let current: AuthSession | null = null
let loaded: Promise<void> | null = null
let refreshing: Promise<AuthSession | null> | null = null
const listeners = new Set<(session: AuthSession | null) => void>()

/** La sesión guardada (la lee del teléfono la primera vez). */
export async function getSession(): Promise<AuthSession | null> {
  loaded ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      current = raw ? (JSON.parse(raw) as AuthSession) : null
    })
    .catch(() => {
      current = null
    })
  await loaded
  return current
}

/** Guarda una sesión nueva (o la borra con `null`) y avisa. */
export async function setSession(session: AuthSession | null): Promise<void> {
  await getSession()
  current = session
  if (session) await AsyncStorage.setItem(KEY, JSON.stringify(session))
  else await AsyncStorage.removeItem(KEY)
  for (const listener of listeners) listener(session)
}

/** Avisa cada vez que cambia la sesión. Devuelve cómo dejar de escuchar. */
export function onSessionChange(
  listener: (session: AuthSession | null) => void
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** El token para May-O Server; si venció, lo renueva. `null` sin sesión. */
export async function getAccessToken(): Promise<string | null> {
  const session = await getSession()
  if (!session) return null
  if (session.expiresAt - MARGIN_SECONDS > Date.now() / 1000) {
    return session.accessToken
  }
  // Varias peticiones a la vez renuevan una sola vez.
  refreshing ??= refresh(session.refreshToken).finally(() => {
    refreshing = null
  })
  return (await refreshing)?.accessToken ?? null
}

/** Pide una sesión nueva; si ya no sirve, la sesión se cierra. */
async function refresh(refreshToken: string): Promise<AuthSession | null> {
  try {
    const response = await fetch(`${readApiUrl()}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken })
    })
    const result = (await response.json()) as { session?: AuthSession }
    // Sin red no se cierra la sesión: se intenta otra vez en la próxima petición.
    if (!response.ok && response.status !== 401) return null
    await setSession(result.session ?? null)
    return result.session ?? null
  } catch {
    return null
  }
}
