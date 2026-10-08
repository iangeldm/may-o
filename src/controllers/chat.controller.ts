import type { Request, Response } from "express"
import { abortOnClose } from "@/libs/stream"
import { ChatService } from "@/services/chat.service"
import type { ChatMessage } from "@/types/chat"
import type { ChatBody } from "@/validators/chat.schema"
import { BaseController } from "./base.controller"

class ChatController extends BaseController {
  /** POST /api/chat — la respuesta en streaming (formato de `useChat`). */
  answer = async (req: Request, res: Response) => {
    const body = req.body as ChatBody
    const stream = await new ChatService(this.auth(req)).answer(
      // zod revisó la forma; los detalles de cada parte los valida el AI SDK.
      { ...body, message: body.message as ChatMessage },
      abortOnClose(res)
    )
    await this.sendUIStream(res, stream)
  }
}

export const chatController = new ChatController()
