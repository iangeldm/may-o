import type { Express } from "express"
import { ENV } from "./config/env"
import { SITE } from "./config/site"
import { createApp } from "./create-app"
import { logger } from "./libs/logger"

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
    setTimeout(() => process.exit(1), 10_000).unref()
  }

  process.on("SIGINT", () => shutdown("SIGINT"))
  process.on("SIGTERM", () => shutdown("SIGTERM"))
  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "Promesa rechazada sin manejar")
  })
}
