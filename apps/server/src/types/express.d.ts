import type { RequestAuth } from "./auth"

// Así se le agregan campos a `Request` de Express.
declare global {
  namespace Express {
    interface Request {
      /** Quién llama; existe en todas las rutas después de `requireUser`. */
      auth?: RequestAuth
    }
  }
}
