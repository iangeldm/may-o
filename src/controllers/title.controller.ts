import type { Request, Response } from "express"
import { abortOnClose } from "@/libs/stream"
import { TitleService } from "@/services/title.service"
import type { TitleBody } from "@/validators/title.schema"
import { BaseController } from "./base.controller"

class TitleController extends BaseController {
  /** POST /api/title — el nombre de una conversación nueva, en texto por partes. */
  write = async (req: Request, res: Response) => {
    const stream = await new TitleService(this.auth(req)).write(
      req.body as TitleBody,
      abortOnClose(res)
    )
    await this.sendTextStream(res, stream)
  }
}

export const titleController = new TitleController()
