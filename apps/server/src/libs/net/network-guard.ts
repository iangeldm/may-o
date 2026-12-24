import { type LookupAddress, lookup } from "node:dns"
import { lookup as lookupAsync } from "node:dns/promises"
import type { LookupFunction } from "node:net"
import {
  Agent,
  type RequestInit as UndiciRequestInit,
  fetch as undiciFetch
} from "undici"
import { LOCAL_MODELS_ENABLED } from "@/libs/ai/providers"
import { checkUrl, isPrivateHost } from "@/libs/net/url-guard"

/*
 * La red del servidor hacia afuera (leer páginas, conectores MCP, Skills Hub).
 * Revisar el nombre antes de pedir no basta: `fetch` lo vuelve a resolver y un
 * DNS con TTL 0 puede contestar una IP pública la primera vez y una interna la
 * segunda (DNS rebinding). Por eso la IP se revisa en el momento de conectar,
 * en el `lookup` del agente, y la conexión va a esa misma IP.
 */

const PRIVATE = "Solo se permiten servidores públicos (no internos)."

type Resolve = (
  hostname: string,
  callback: (error: Error | null, addresses: LookupAddress[]) => void
) => void

const resolveAll: Resolve = (hostname, callback) =>
  lookup(hostname, { all: true }, callback)

/**
 * Un `lookup` para `net.connect` que falla si alguna IP del nombre es privada.
 * `resolve` se cambia en las pruebas.
 */
export function createGuardedLookup(
  allowLocal: boolean,
  resolve: Resolve = resolveAll
): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname, (error, addresses) => {
      if (error) return callback(error, "", 0)
      const usable = addresses.filter(
        (item) => !options.family || item.family === options.family
      )
      if (usable.length === 0) {
        const missing = Object.assign(
          new Error(`No encontramos ${hostname}.`),
          {
            code: "ENOTFOUND"
          }
        )
        return callback(missing, "", 0)
      }
      if (!allowLocal && usable.some(({ address }) => isPrivateHost(address))) {
        return callback(new Error(PRIVATE), "", 0)
      }
      if (options.all) {
        return (callback as unknown as (e: null, a: LookupAddress[]) => void)(
          null,
          usable
        )
      }
      callback(null, usable[0].address, usable[0].family)
    })
  }
}

const agent = new Agent({
  connect: { lookup: createGuardedLookup(LOCAL_MODELS_ENABLED) }
})

/**
 * Revisión rápida antes de conectar, para dar un error claro (el agente es el
 * que de verdad frena).
 */
async function assertPublicUrl(value: string): Promise<URL> {
  const problem = checkUrl(value, LOCAL_MODELS_ENABLED)
  if (problem) throw new Error(problem)

  const url = new URL(value)
  if (LOCAL_MODELS_ENABLED) return url

  const addresses = await lookupAsync(url.hostname, { all: true }).catch(() => {
    throw new Error(`No encontramos el servidor ${url.hostname}.`)
  })
  if (addresses.some(({ address }) => isPrivateHost(address))) {
    throw new Error(PRIVATE)
  }
  return url
}

/** `fetch` que revisa cada dirección (también al conectar) y no sigue redirecciones. */
export async function guardedFetch(
  input: string | URL | Request,
  init?: RequestInit
): Promise<Response> {
  const href = input instanceof Request ? input.url : String(input)
  await assertPublicUrl(href)

  // Los tipos de `fetch` de Node y los de undici no coinciden, pero en
  // ejecución son los mismos objetos (Headers, AbortSignal, ReadableStream).
  const fromRequest =
    input instanceof Request
      ? {
          method: input.method,
          headers: input.headers,
          body: input.body,
          signal: input.signal,
          duplex: "half"
        }
      : {}
  try {
    const response = await undiciFetch(href, {
      ...fromRequest,
      ...init,
      redirect: "error",
      dispatcher: agent
    } as UndiciRequestInit)
    return response as unknown as Response
  } catch (error) {
    // `fetch failed` esconde el motivo: si fue la guarda, se dice claro.
    const cause = (error as { cause?: unknown }).cause
    if (cause instanceof Error && cause.message === PRIVATE) {
      throw new Error(PRIVATE, { cause: error })
    }
    throw error
  }
}

/**
 * El cuerpo como texto, leyendo como mucho `maxBytes` (una página enorme no
 * llena la memoria). Lo que sobra se corta.
 */
export async function readTextLimited(
  response: Response,
  maxBytes: number
): Promise<string> {
  if (!response.body) return ""
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ""
  let read = 0
  try {
    while (read < maxBytes) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk =
        value.byteLength > maxBytes - read
          ? value.subarray(0, maxBytes - read)
          : value
      read += chunk.byteLength
      text += decoder.decode(chunk, { stream: true })
    }
    return text + decoder.decode()
  } finally {
    await reader.cancel().catch(() => {})
  }
}
