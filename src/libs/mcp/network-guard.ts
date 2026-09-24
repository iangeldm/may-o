import { lookup } from "node:dns/promises"
import "server-only"
import { LOCAL_MODELS_ENABLED } from "@/libs/ai/providers"
import { checkUrl, isPrivateHost } from "@/libs/mcp/url-guard"

/**
 * Revisa una dirección antes de que el servidor se conecte: la forma
 * (`checkUrl`) y, además, a qué IP apunta de verdad el nombre, así un
 * dominio público no puede esconder una IP interna. Lanza un error en
 * español si no se puede usar.
 */
async function assertPublicUrl(value: string): Promise<URL> {
  const problem = checkUrl(value, LOCAL_MODELS_ENABLED)
  if (problem) throw new Error(problem)

  const url = new URL(value)
  if (LOCAL_MODELS_ENABLED) return url

  const addresses = await lookup(url.hostname, { all: true }).catch(() => {
    throw new Error(`No encontramos el servidor ${url.hostname}.`)
  })
  if (addresses.some(({ address }) => isPrivateHost(address))) {
    throw new Error("Solo se permiten servidores públicos (no internos).")
  }
  return url
}

/** `fetch` que revisa cada dirección y no sigue redirecciones. */
export async function guardedFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const href = input instanceof Request ? input.url : String(input)
  await assertPublicUrl(href)
  return fetch(input, { ...init, redirect: "error" })
}
