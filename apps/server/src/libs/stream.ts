import type { ServerResponse } from "node:http"

/**
 * Una señal que se cancela si el cliente cierra la conexión antes de que
 * termine la respuesta (detuvo el chat, cerró la app). Así el modelo deja de
 * escribir y de gastar. Se mira `res` y no `req`: en Node, `req` emite
 * "close" apenas termina de leer el cuerpo, aunque la respuesta siga.
 */
export function abortOnClose(res: ServerResponse): AbortSignal {
  const controller = new AbortController()
  res.on("close", () => {
    if (!res.writableFinished) controller.abort()
  })
  return controller.signal
}
