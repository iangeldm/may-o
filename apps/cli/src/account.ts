import { spawn } from "node:child_process"
import os from "node:os"
import { detectPlatform } from "@may-o/agent"
import { apiUrl, webUrl } from "./config"
import { readSecret, removeSecret, saveSecret } from "./secrets"

/*
 * Tu cuenta de May-O desde la terminal: entrar con el navegador (un código
 * de dispositivo, como `gh auth login`) o con correo y contraseña, renovar la
 * sesión y hablar con May-O Server.
 * Con la cuenta, los modelos sin clave propia pasan por el servidor (su
 * clave y tu límite de gasto). La sesión vive en el llavero.
 */

export interface AuthSession {
  accessToken: string
  refreshToken: string
  /** Segundos Unix. */
  expiresAt: number
  user?: { id: string; email: string }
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

export interface DeviceLogin {
  userCode: string
  /** La página de la web con el código ya puesto. */
  url: string
  /** Espera a que la persona autorice (o cancele, o venza). */
  done: Promise<AuthSession>
  cancel: () => void
}

/**
 * Entrar con el navegador: pide un código, abre la web (/cli?code=…) y
 * pregunta hasta que la persona autoriza. Sirve también por SSH: si no hay
 * navegador, basta con abrir la dirección en otro equipo.
 */
export async function startBrowserLogin(
  options: { open?: boolean } = {}
): Promise<DeviceLogin> {
  const response = await fetch(`${apiUrl()}/api/auth/device`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label: `mayo en ${os.hostname()}`.slice(0, 80) }),
    signal: AbortSignal.timeout(20_000)
  }).catch(() => null)
  const data = (await response?.json().catch(() => null)) as {
    deviceCode?: string
    userCode?: string
    interval?: number
    expiresIn?: number
  } | null
  if (!response?.ok || !data?.deviceCode || !data.userCode) {
    throw new Error(
      `No pudimos hablar con May-O Server (${apiUrl()}). Revisa tu conexión.`
    )
  }
  const { deviceCode, userCode } = data
  const url = `${webUrl()}/cli?code=${encodeURIComponent(userCode)}`
  if (options.open !== false) openInBrowser(url)

  let cancelled = false
  const interval = Math.max(2, data.interval ?? 3) * 1000
  const until = Date.now() + (data.expiresIn ?? 600) * 1000

  const done = (async () => {
    while (!cancelled && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, interval))
      if (cancelled) break
      const poll = await fetch(`${apiUrl()}/api/auth/device/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceCode }),
        signal: AbortSignal.timeout(20_000)
      }).catch(() => null)
      // Sin red un momento: se vuelve a preguntar.
      if (!poll?.ok) continue
      const result = (await poll.json().catch(() => ({}))) as {
        status?: string
        session?: AuthSession
      }
      if (result.session) {
        await saveSecret(SESSION, JSON.stringify(result.session))
        return result.session
      }
      if (result.status === "denied")
        throw new Error("Cancelaste el código en la web.")
      if (result.status === "expired") break
    }
    throw new Error(
      cancelled ? "Cancelado." : "El código venció. Vuelve a intentarlo."
    )
  })()

  return { userCode, url, done, cancel: () => void (cancelled = true) }
}

/** Abre una dirección en el navegador de este equipo (sin esperar). */
export function openInBrowser(url: string) {
  const platform = detectPlatform()
  const [command, args] =
    platform === "windows"
      ? // `start` con cmd rompe las URL con &; rundll32 las abre tal cual.
        ["rundll32", ["url.dll,FileProtocolHandler", url]]
      : platform === "macos"
        ? ["open", [url]]
        : ["xdg-open", [url]]
  try {
    spawn(command, args as string[], {
      stdio: "ignore",
      detached: true
    })
      .on("error", () => undefined)
      .unref()
  } catch {
    // Sin navegador (un servidor): la dirección se muestra en la terminal.
  }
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
