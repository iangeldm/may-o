/*
 * Un error que ya sabe qué decirle al cliente: su código HTTP y un mensaje en
 * español. El middleware de errores lo responde tal cual; cualquier otro
 * error se responde como 500 sin detalles.
 */

export class HttpError extends Error {
  override name = "HttpError"

  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
  }

  static badRequest(message: string) {
    return new HttpError(400, message)
  }

  static unauthorized(message = "Inicia sesión.") {
    return new HttpError(401, message)
  }

  static notFound(message = "No encontramos lo que buscas.") {
    return new HttpError(404, message)
  }

  static badGateway(message: string) {
    return new HttpError(502, message)
  }
}

/** Mensajes que se repiten en varias capas. */
export const NO_SESSION = "Tu sesión terminó. Vuelve a iniciar sesión."
export const SAVE_ERROR = "No pudimos guardar los cambios. Intenta de nuevo."
