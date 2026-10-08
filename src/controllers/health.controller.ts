import type { Request, Response } from "express"
import { SITE } from "@/config/site"
import { BaseController } from "./base.controller"

/** Para monitores y para que los clientes sepan si el servidor está arriba. */
class HealthController extends BaseController {
  check = (_req: Request, res: Response) => {
    this.json(res, {
      ok: true,
      name: SITE.brand.name,
      version: SITE.server.version
    })
  }
}

export const healthController = new HealthController()
