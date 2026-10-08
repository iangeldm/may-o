import type { Request, Response } from "express"
import { abortOnClose } from "@/libs/stream"
import { BattleService } from "@/services/battle.service"
import type { BattleBody } from "@/validators/battle.schema"
import { BaseController } from "./base.controller"

class BattleController extends BaseController {
  /** POST /api/battle — la respuesta de un modelo, sin guardar. */
  answer = async (req: Request, res: Response) => {
    const stream = await new BattleService(this.auth(req)).answer(
      req.body as BattleBody,
      abortOnClose(res)
    )
    await this.sendUIStream(res, stream)
  }
}

export const battleController = new BattleController()
