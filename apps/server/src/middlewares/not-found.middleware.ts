import type { Request, Response } from "express"

/** Una ruta que no existe (va después de todas las rutas). */
export function notFound(req: Request, res: Response) {
  res
    .status(404)
    .type("text/plain")
    .send(`No existe la ruta ${req.method} ${req.path}.`)
}
