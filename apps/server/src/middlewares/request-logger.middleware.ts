import { pinoHttp } from "pino-http"
import { logger } from "@/libs/logger"

/**
 * Una línea por petición: método, ruta, código y cuánto tardó. Sin cuerpos
 * (llevan conversaciones) y con los tokens tapados (`logger` los redacta).
 */
export const requestLogger = pinoHttp({
  logger,
  genReqId: (req, res) => {
    const id = req.headers["x-request-id"]?.toString() || crypto.randomUUID()
    res.setHeader("X-Request-Id", id)
    return id
  },
  customLogLevel: (_req, res, error) => {
    if (error || res.statusCode >= 500) return "error"
    if (res.statusCode >= 400) return "warn"
    return "info"
  },
  // `/health` lo llaman los monitores cada pocos segundos: no ensucia el registro.
  autoLogging: { ignore: (req) => req.url?.endsWith("/health") ?? false },
  serializers: {
    req: (req) => ({ id: req.id, method: req.method, url: req.url }),
    res: (res) => ({ statusCode: res.statusCode })
  }
})
