import { apiUrl } from "./config"
import { readSecret, removeSecret, saveSecret } from "./secrets"

/*
 * Tu cuenta de May-O desde la terminal: entrar con correo y contraseña
 * (POST /api/auth/sign-in), renovar la sesión y hablar con May-O Server.
 * Con la cuenta, los modelos sin clave propia pasan por el servidor (su
 * clave y tu límite de gasto). La sesión vive en el llavero.
 */

export interface AuthSession {
  accessToken: string
  refreshToken: string
  /** Segundos Unix. */
  expiresAt: number
}

const SESSION = "session"
// Se renueva un minuto antes de que venza.
const MARGIN_S = 60

export async function readSession(): Promise<AuthSession | null> {
  const raw = await readSecret(SESSION)
  if (!raw) return null
  try {
    return JSON.parse(raw) as AuthSession
  } catch {
    return null
  }
}

export async function signIn(email: string, password: string) {
  const response = await fetch(`${apiUrl()}/api/auth/sign-in`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(20_000)
  })
  const data = (await response.json().catch(() => ({}))) as {
    session?: AuthSession
    error?: string
  }
  if (!response.ok || !data.session) {
    throw new Error(data.error ?? "No pudimos iniciar sesión.")
  }
  await saveSecret(SESSION, JSON.stringify(data.session))
  return data.session
}

export async function signOut() {
  const session = await readSession()
  if (session) {
    await fetch(`${apiUrl()}/api/auth/sign-out`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.accessToken}` },
      signal: AbortSignal.timeout(10_000)
    }).catch(() => undefined)
  }
  await removeSecret(SESSION)
}

/** El token vigente (lo renueva si vence); `null` sin sesión. */
export async function accessToken(): Promise<string | null> {
  const session = await readSession()
  if (!session) return null
  if (session.expiresAt - MARGIN_S > Date.now() / 1000) {
    return session.accessToken
  }
  const response = await fetch(`${apiUrl()}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken: session.refreshToken }),
    signal: AbortSignal.timeout(20_000)
  }).catch(() => null)
  if (!response) return session.accessToken // Sin red: que falle el pedido, no la sesión.
  if (response.status === 401) {
    await removeSecret(SESSION)
    return null
  }
  const data = (await response.json().catch(() => ({}))) as {
    session?: AuthSession
  }
  if (!data.session) return session.accessToken
  await saveSecret(SESSION, JSON.stringify(data.session))
  return data.session.accessToken
}

/** Un pedido a May-O Server con la sesión. */
export async function api<T>(
  pathname: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const token = await accessToken()
  if (!token) throw new Error("No has iniciado sesión: corre `mayo login`.")
  const response = await fetch(`${apiUrl()}/api${pathname}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {})
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(30_000)
  })
  if (!response.ok) {
    throw new Error(
      (await response.text().catch(() => "")) ||
        `May-O Server respondió ${response.status}.`
    )
  }
  return (await response.json()) as T
}
