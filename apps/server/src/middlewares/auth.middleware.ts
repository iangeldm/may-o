import type { NextFunction, Request, Response } from "express"
import { HttpError, NO_SESSION } from "@/libs/errors/http-error"
import { createUserClient } from "@/libs/supabase/client"

/** El token de `Authorization: Bearer <jwt>`, o `null`. */
export function readBearerToken(req: Request): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")
  return match ? match[1].trim() : null
}

/**
 * Exige una sesión de Supabase. Valida el token con Supabase (no basta con
 * leerlo: podría estar vencido o ser falso) y deja en `req.auth` a la persona
 * y un cliente con su token, así cada consulta pasa por RLS.
 */
export async function requireUser(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const token = readBearerToken(req)
  if (!token) throw HttpError.unauthorized("Inicia sesión.")

  const supabase = createUserClient(token)
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) throw HttpError.unauthorized(NO_SESSION)

  req.auth = { user: data.user, supabase }
  next()
}
