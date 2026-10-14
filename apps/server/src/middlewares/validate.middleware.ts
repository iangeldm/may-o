import type { NextFunction, Request, Response } from "express"
import type { ZodType } from "zod"
import { HttpError } from "@/libs/errors/http-error"

/** Lo que se revisa de una petición; cada parte es opcional. */
interface RequestSchemas {
  body?: ZodType
  params?: ZodType
}

/**
 * Revisa el cuerpo y los parámetros con zod antes del controller. Si algo no
 * cuadra responde 400 con el primer problema; si cuadra, deja los datos ya
 * limpios (sin campos de más) en `req.body` y `req.params`.
 */
export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    for (const key of ["params", "body"] as const) {
      const schema = schemas[key]
      if (!schema) continue

      const parsed = schema.safeParse(req[key] ?? {})
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message ?? "Datos no válidos."
        throw HttpError.badRequest(message)
      }
      // `req.params` es de solo lectura en Express 5: se reemplazan sus campos.
      if (key === "params") Object.assign(req.params, parsed.data)
      else req.body = parsed.data
    }
    next()
  }
}
