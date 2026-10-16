import { createServer } from "node:http"
import { readConfig } from "../config"
import { log } from "../logs"
import { createApi } from "./api"
import { describeSandbox, prepareSandbox } from "./sandbox"
import { listUsers, serverDir } from "./users"
import { masterKey } from "./vault"

/*
 * `mayo serve`: la API para conectarse desde afuera (escritorio, teléfono,
 * Telegram). Por defecto solo escucha en este equipo (127.0.0.1); para
 * abrirlo a la red, ponlo detrás de HTTPS (Caddy, nginx, Cloudflare Tunnel):
 * el token viaja en cada pedido.
 */

export interface ServeOptions {
  host?: string
  port?: number
}

export async function serve(version: string, options: ServeOptions = {}) {
  const config = readConfig().serve ?? {}
  const host = options.host ?? config.host ?? "127.0.0.1"
  const port = options.port ?? config.port ?? 4747

  if (listUsers().length === 0) {
    throw new Error(
      "No hay nadie en este servidor. Crea a la dueña: mayo users add <nombre> --admin"
    )
  }
  masterKey() // Crea la llave maestra antes del primer pedido.
  // ¿Docker para la terminal de las invitadas? (y sin contenedores viejos).
  const sandbox = await prepareSandbox({ prune: true })

  const server = createServer(createApi(version))
  // Un turno largo puede tardar: sin tope por pedido; el keep-alive del SSE lo mantiene.
  server.requestTimeout = 0
  server.headersTimeout = 30_000

  return new Promise<void>((resolve, reject) => {
    server.once("error", (error) => {
      log(
        "serve",
        "error",
        `no pudo escuchar en ${host}:${port}: ${error.message}`
      )
      reject(error)
    })
    server.listen(port, host, () => {
      const local =
        host === "127.0.0.1" || host === "localhost" || host === "::1"
      process.stdout.write(
        [
          `mayo serve ${version} en http://${host}:${port}`,
          `Datos: ${serverDir()}`,
          `Personas: ${listUsers().length} (mayo users list)`,
          describeSandbox(sandbox),
          local
            ? "Solo este equipo. Para la red: --host 0.0.0.0 detrás de HTTPS."
            : "Abierto a la red: úsalo solo detrás de HTTPS (el token viaja en cada pedido).",
          ""
        ].join("\n")
      )
      log("serve", "info", `escuchando en http://${host}:${port} (${version})`)
      const stop = () => {
        log("serve", "info", "se detuvo")
        server.close(() => resolve())
      }
      process.once("SIGINT", stop)
      process.once("SIGTERM", stop)
    })
  })
}
