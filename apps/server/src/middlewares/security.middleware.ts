import cors from "cors"
import helmet from "helmet"
import { ENV } from "@/config/env"

/*
 * Cabeceras de seguridad y CORS. Solo los orígenes de `ALLOWED_ORIGINS`
 * (la ventana del escritorio) pueden llamar desde un navegador; la app del
 * teléfono es nativa y no manda `Origin`, así que CORS no la frena (la
 * protege el token).
 */

export const securityHeaders = helmet({
  // Es un API: no sirve páginas, así que no necesita políticas de contenido.
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
})

export const corsPolicy = cors({
  origin: (origin, callback) => {
    if (!origin || ENV.ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true)
    }
    callback(null, false)
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Authorization",
    "Content-Type",
    "X-Request-Id",
    "X-App-Return"
  ],
  exposedHeaders: ["X-Request-Id", "RateLimit", "RateLimit-Policy"],
  maxAge: 600
})
