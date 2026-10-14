import "server-only"
import { readKeyBridge } from "@/libs/ai/server/local-credentials"
import type { RemoteCredential } from "../types"

/*
 * Hablar con tu `mayo serve` desde el servidor local: la dirección y el token
 * los da Electron por su puente (electron/remote-instance.ts); la página
 * nunca ve el token. Cada pedido lleva `Authorization: Bearer mayo_…`.
 */

const TIMEOUT_MS = 15_000

/** Un error del servidor remoto, con su mensaje en español. */
export class RemoteError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }
}

/** La instancia guardada, o `null` si no hay (o Electron no está). */
export async function readRemote(): Promise<RemoteCredential | null> {
  const data = (await readKeyBridge("/remote").catch(
    () => null
  )) as RemoteCredential | null
  return data?.url && data.token ? data : null
}

/**
 * Un pedido a tu servidor. Sin instancia, sin red o con un error, lanza
 * `RemoteError` con algo que se puede mostrar. `stream`: sin tope de tiempo
 * (una respuesta del agente puede tardar).
 */
export async function remoteFetch(
  path: string,
  init: RequestInit & { stream?: boolean } = {},
  remote?: RemoteCredential | null
): Promise<Response> {
  const instance = remote ?? (await readRemote())
  if (!instance) {
    throw new RemoteError(
      404,
      "Agrega tu servidor en Configuración → Instancia remota."
    )
  }
  const { stream, ...rest } = init
  let response: Response
  try {
    response = await fetch(`${instance.url}${path}`, {
      ...rest,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${instance.token}`,
        ...(rest.body ? { "Content-Type": "application/json" } : {}),
        ...rest.headers
      },
      signal:
        rest.signal ?? (stream ? undefined : AbortSignal.timeout(TIMEOUT_MS))
    })
  } catch {
    throw new RemoteError(
      502,
      `No pudimos conectar con ${instance.name}. ¿Está encendido y la dirección es correcta?`
    )
  }
  if (response.ok) return response
  throw new RemoteError(response.status, await errorOf(response))
}

/** Igual que `remoteFetch`, con la respuesta en JSON. */
export async function remoteJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await remoteFetch(path, init)
  return (await response.json()) as T
}

/** El mensaje para la persona: el del servidor o uno por su código. */
async function errorOf(response: Response): Promise<string> {
  if (response.status === 401) {
    return "Tu servidor no acepta el token. Revísalo en Configuración → Instancia remota."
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
