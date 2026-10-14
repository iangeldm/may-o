import type { NextFunction, Request, Response } from "express"
import { MulterError } from "multer"
import { HttpError } from "@/libs/errors/http-error"
import { logger } from "@/libs/logger"

/*
 * El último middleware: convierte cualquier error en una respuesta. Los
 * errores se responden como texto plano en español, igual que la web, así el
 * chat de las apps los muestra tal cual. Nunca sale el detalle interno (stack,
 * SQL, claves): eso va solo al registro.
 */

const GENERIC = "Algo falló en el servidor. Intenta de nuevo."

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Si la respuesta ya empezó (un stream), solo queda cortarla.
  if (res.headersSent) return next(error)

  const { status, message } = describe(error)
  if (status >= 500) {
    logger.error({ err: error, path: req.path }, "Error en una petición")
  }
  res.status(status).type("text/plain").send(message)
}

function describe(error: unknown): { status: number; message: string } {
  if (error instanceof HttpError) {
    return { status: error.status, message: error.message }
  }
  if (error instanceof MulterError) {
    return {
      status: error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "El archivo es demasiado grande."
          : "No pudimos leer el archivo."
    }
  }
  // Los errores de `express.json()` traen su código en `status` y un `type`.
  const parser = error as { status?: number; type?: string }
  if (parser.type === "entity.too.large") {
    return { status: 413, message: "El mensaje es demasiado grande." }
  }
  if (parser.type === "entity.parse.failed") {
    return { status: 400, message: "El cuerpo no es un JSON válido." }
  }
  return { status: 500, message: GENERIC }
}
