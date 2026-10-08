import type { Request, Response } from "express"
import { SITE } from "@/config/site"

/** /api/health: para monitores y para que los clientes sepan si el servidor está arriba. */
export class HealthController {
  static check(_req: Request, res: Response) {
    res.json({ ok: true, name: SITE.brand.name, version: SITE.server.version })
  }
}
