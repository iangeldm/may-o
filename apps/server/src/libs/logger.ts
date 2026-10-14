import { pino } from "pino"
import { ENV } from "@/config/env"

/*
 * El registro del servidor. En desarrollo se ve con colores (pino-pretty); en
 * producción, una línea JSON por evento. Nunca se escriben tokens ni claves:
 * `redact` los tapa aunque alguien los pase por error.
 */
export const logger = pino({
  level: ENV.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.apiKey",
      "*.api_key",
      "*.token"
    ],
    censor: "[oculto]"
  },
  transport:
    ENV.NODE_ENV === "development"
      ? { target: "pino-pretty", options: { colorize: true } }
      : undefined
})
