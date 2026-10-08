import express from "express"
import { ENV } from "@/config/env"
import { SITE } from "@/config/site"
import { errorHandler } from "@/middlewares/error.middleware"
import { notFound } from "@/middlewares/not-found.middleware"
import { generalLimit } from "@/middlewares/rate-limit.middleware"
import { requestLogger } from "@/middlewares/request-logger.middleware"
import { corsPolicy, securityHeaders } from "@/middlewares/security.middleware"
import { routes } from "@/routes"

/**
 * La app de Express, sin escuchar en ningún puerto (así las pruebas la usan
 * directo). El orden importa: seguridad → registro → límites → cuerpo →
 * rutas → 404 → errores.
 */
export function createApp() {
  const app = express()

  // Detrás de un proxy, para leer la IP real (la usan los límites).
  app.set("trust proxy", ENV.TRUST_PROXY)
  app.disable("x-powered-by")

  app.use(securityHeaders)
  app.use(corsPolicy)
  if (ENV.NODE_ENV !== "test") app.use(requestLogger)
  app.use(generalLimit)
  app.use(express.json({ limit: SITE.server.jsonLimit }))

  app.use(SITE.server.apiPrefix, routes)

  app.use(notFound)
  app.use(errorHandler)
  return app
}
