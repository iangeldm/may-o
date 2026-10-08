import type { Request } from "express"
import { ipKeyGenerator, rateLimit } from "express-rate-limit"
import { SITE } from "@/config/site"

const { windowMs, general, ai } = SITE.server.rateLimit

/*
 * Límites de peticiones por minuto, para que nadie sature el servidor ni gaste
 * de golpe. Se cuentan por persona (con sesión) o por IP. Viven en memoria:
 * con varias instancias del servidor hay que pasarlos a Redis/Upstash.
 */

/** Por persona si ya pasó `requireUser`; si no, por IP (IPv6 por bloque). */
function keyOf(req: Request): string {
  return req.auth?.user.id ?? ipKeyGenerator(req.ip ?? "")
}

function limiter(limit: number, message: string) {
  return rateLimit({
    windowMs,
    limit,
    keyGenerator: keyOf,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).type("text/plain").send(message)
    }
  })
}

/** Todo el API. */
export const generalLimit = limiter(
  general,
  "Demasiados pedidos. Espera un minuto."
)

/** Lo que llama a un modelo de IA (cuesta dinero o cupo gratis). */
export const aiLimit = limiter(
  ai,
  "Estás pidiendo respuestas muy rápido. Espera un minuto y vuelve a intentarlo."
)
