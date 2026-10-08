import type { Request, Response } from "express"
import { ModelService } from "@/services/model.service"
import { BaseController } from "./base.controller"

class ModelsController extends BaseController {
  /** GET /api/models — `{ models, failed }` con todas las claves de quien llama. */
  list = async (req: Request, res: Response) => {
    this.json(res, await new ModelService(this.auth(req)).list())
  }
}

export const modelsController = new ModelsController()
