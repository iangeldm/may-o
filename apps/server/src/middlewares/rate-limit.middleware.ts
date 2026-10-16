import type { Request } from "express"
import { ipKeyGenerator, rateLimit } from "express-rate-limit"
import { ENV } from "@/config/env"
import { SITE } from "@/config/site"
import { UpstashStore } from "@/libs/upstash-store"

const { windowMs, general, ai, hub } = SITE.server.rateLimit
const UPSTASH =
  ENV.UPSTASH_REDIS_REST_URL && ENV.UPSTASH_REDIS_REST_TOKEN
    ? { url: ENV.UPSTASH_REDIS_REST_URL, token: ENV.UPSTASH_REDIS_REST_TOKEN }
    : null

/*
 * Límites de peticiones por minuto, para que nadie sature el servidor ni gaste
 * de golpe. Se cuentan por persona (con sesión) o por IP. Con Upstash
 * (`UPSTASH_REDIS_REST_*`) se comparten entre instancias; sin él, en memoria
 * de cada instancia.
 */

/** Por persona si ya pasó `requireUser`; si no, por IP (IPv6 por bloque). */
function keyOf(req: Request): string {
  return req.auth?.user.id ?? ipKeyGenerator(req.ip ?? "")
}

function limiter(name: string, limit: number, message: string) {
  return rateLimit({
    windowMs,
    ...(UPSTASH && { store: new UpstashStore(UPSTASH, name) }),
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
  "general",
  general,
  "Demasiados pedidos. Espera un minuto."
)

/** Lo que llama a un modelo de IA (cuesta dinero o cupo gratis). */
export const aiLimit = limiter(
  "ai",
  ai,
  "Estás pidiendo respuestas muy rápido. Espera un minuto y vuelve a intentarlo."
)

/** El Skills Hub (cada pedido baja varias cosas de GitHub). */
export const hubLimit = limiter(
  "hub",
  hub,
  "Estás revisando skills muy rápido. Espera un minuto y vuelve a intentarlo."
)
