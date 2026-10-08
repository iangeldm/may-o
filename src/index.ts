import type { Express } from "express"
import { ENV } from "./config/env"
import { SITE } from "./config/site"
import { createApp } from "./create-app"
import { logger } from "./libs/logger"

/*
 * Arranca el servidor. En Vercel no se escucha ningún puerto: la plataforma
 * toma la app del `export default` y la corre como función. En el resto
 * (tu equipo, un VPS…) escucha en HOST:PORT; 127.0.0.1 por defecto: solo
 * este equipo. Para que la app del teléfono lo vea en tu Wi-Fi, HOST=0.0.0.0.
 */
const app = createApp()

if (!ENV.VERCEL) listen(app)

export default app

function listen(app: Express) {
  const server = app.listen(ENV.PORT, ENV.HOST, () => {
    logger.info(
      `${SITE.brand.name} Server ${SITE.server.version} en http://${ENV.HOST}:${ENV.PORT}${SITE.server.apiPrefix}`
    )
  })

  // Las respuestas en streaming pueden durar; más allá de esto se cortan.
  server.requestTimeout = SITE.server.streamTimeoutMs

  /** Al apagar (Ctrl+C, un deploy): deja terminar lo que está en curso. */
  function shutdown(signal: string) {
    logger.info(`${signal}: cerrando el servidor…`)
    server.close(() => process.exit(0))
    // Si algo se queda colgado, se sale igual.
    setTimeout(() => process.exit(1), 10_000).unref()
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))
  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "Promesa rechazada sin manejar")
  })
}
