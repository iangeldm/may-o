import type { Request, Response } from "express"
import { abortOnClose } from "@/libs/stream"
import { SpeechService } from "@/services/speech.service"
import type { SpeechBody } from "@/validators/speech.schema"
import { BaseController } from "./base.controller"

class SpeechController extends BaseController {
  /** POST /api/speech — el mp3 de un texto, leído con una voz de la nube. */
  speak = async (req: Request, res: Response) => {
    const { voice, text } = req.body as SpeechBody
    const audio = await new SpeechService(this.auth(req)).speak(
      voice,
      text,
      abortOnClose(res)
    )
    await this.sendBytes(res, audio, "audio/mpeg")
  }
}

export const speechController = new SpeechController()
