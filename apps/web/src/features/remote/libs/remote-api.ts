import type {
  RemoteMe,
  RemoteStatus,
  RemoteThread,
  TelegramPairing,
  TelegramStatus
} from "../types"
import { readRemote } from "./remote-instance"

/*
 * La API de tu servidor (`mayo serve`), llamada directo desde el navegador:
 * cada pedido lleva `Authorization: Bearer mayo_…`. El servidor tiene que
 * permitir esta web (`mayo serve --cors <origen>`). Lecturas con
 * `.catch(() => null)` y escrituras con `{ error }` en español.
 */

const TIMEOUT_MS = 15_000

/** Un error de tu servidor con un mensaje para mostrar. */
export class RemoteError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

/** Un pedido JSON a tu servidor; lanza `RemoteError`. */
export async function remoteJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const remote = readRemote()
  if (!remote) {
    throw new RemoteError(
      404,
      "Agrega tu servidor en Configuración → Tu servidor."
    )
  }
  let response: Response
  try {
    response = await fetch(`${remote.url}${path}`, {
      ...init,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${remote.token}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers
      },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
  } catch {
    // Un fallo de red y un CORS sin permiso se ven igual desde el navegador.
    throw new RemoteError(502, unreachable(remote.name))
  }
  if (!response.ok)
    throw new RemoteError(response.status, await remoteErrorOf(response))
  return (await response.json()) as T
}

/** Qué decir cuando el navegador no llegó al servidor. */
export function unreachable(name: string) {
  return `No pudimos conectar con ${name}. ¿Está encendido y la dirección es correcta? Si es tu servidor, debe permitir esta web: mayo serve --cors ${window.location.origin}`
}

/** El mensaje para la persona: el del servidor o uno por su código. */
export async function remoteErrorOf(response: Response): Promise<string> {
  if (response.status === 401) {
    return "Tu servidor no acepta el token. Revísalo en Configuración → Tu servidor."
  }
  const body = (await response.json().catch(() => null)) as {
    error?: unknown
  } | null
  if (typeof body?.error === "string" && body.error) return body.error
  if (response.status === 404) {
    return "Esa dirección no parece un servidor de May-O (mayo serve)."
  }
  return `Tu servidor respondió ${response.status}.`
}

function failure(error: unknown): { error: string } {
  return {
    error:
      error instanceof RemoteError
        ? error.message
        : "Algo falló al hablar con tu servidor."
  }
}

/** Probar la conexión: la versión del servidor y quién eres en él. */
export async function getRemoteStatus(): Promise<RemoteStatus> {
  try {
    const health = await remoteJson<{ version?: string }>("/v1/health")
    const me = await remoteJson<RemoteMe>("/v1/me")
    return { ok: true, version: health.version ?? "?", me }
  } catch (error) {
    return { ok: false, ...failure(error) }
  }
}

export async function setRemoteModel(
  model: string
): Promise<{ error?: string }> {
  const id = model.trim()
  if (id.length < 3 || id.length > 200 || !id.includes(":")) {
    return {
      error:
        "Escribe el modelo como proveedor:modelo, p. ej. openrouter:openrouter/free"
    }
  }
  return remoteJson("/v1/settings", {
    method: "PUT",
    body: JSON.stringify({ model: id })
  })
    .then(() => ({}))
    .catch(failure)
}

export async function listRemoteThreads(): Promise<
  RemoteThread[] | { error: string }
> {
  return remoteJson<RemoteThread[]>("/v1/threads").catch(failure)
}

export async function createRemoteThread(): Promise<
  { id: string } | { error: string }
> {
  return remoteJson<RemoteThread>("/v1/threads", { method: "POST", body: "{}" })
    .then((thread) => ({ id: thread.id }))
    .catch(failure)
}

export async function getRemoteThread(id: string): Promise<
  | {
      thread: RemoteThread
      messages: unknown[]
      running: boolean
    }
  | { error: string }
> {
  return remoteJson<{
    thread: RemoteThread
    messages: unknown[]
    running: boolean
  }>(`/v1/threads/${encodeURIComponent(id)}`).catch(failure)
}

export async function deleteRemoteThread(
  id: string
): Promise<{ error?: string }> {
  return remoteJson(`/v1/threads/${encodeURIComponent(id)}`, {
    method: "DELETE"
  })
    .then(() => ({}))
    .catch(failure)
}

export async function setRemotePermission(
  id: string,
  mode: RemoteThread["permissionMode"]
): Promise<{ error?: string }> {
  return remoteJson(`/v1/threads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ mode })
  })
    .then(() => ({}))
    .catch(failure)
}

/** Detener la respuesta en curso (el servidor la sigue si cierras la pestaña). */
export async function stopRemoteThread(id: string): Promise<void> {
  await remoteJson(`/v1/threads/${encodeURIComponent(id)}/stop`, {
    method: "POST"
  }).catch(() => {})
}

export async function getRemoteTelegram(): Promise<TelegramStatus | null> {
  return remoteJson<TelegramStatus>("/v1/telegram").catch(() => null)
}

export async function pairRemoteTelegram(): Promise<
  { pairing: TelegramPairing } | { error: string }
> {
  return remoteJson<TelegramPairing>("/v1/telegram/pair", { method: "POST" })
    .then((pairing) => ({ pairing }))
    .catch(failure)
}

export async function unlinkRemoteTelegram(): Promise<{ error?: string }> {
  return remoteJson("/v1/telegram", { method: "DELETE" })
    .then(() => ({}))
    .catch(failure)
}
