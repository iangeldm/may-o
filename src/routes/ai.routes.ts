import { Router } from "express"
import { AiController } from "@/controllers/ai.controller"
import { aiLimit } from "@/middlewares/rate-limit.middleware"
import { validate } from "@/middlewares/validate.middleware"
import { BattleBody } from "@/validators/battle.schema"
import { ChatBody } from "@/validators/chat.schema"
import { SpeechBody } from "@/validators/speech.schema"
import { TitleBody } from "@/validators/title.schema"

/*
 * Lo que llama a un modelo o a una voz de la nube: gasta dinero o cupo, así
 * que lleva su propio límite por minuto (`aiLimit`) además del general.
 */
export const aiRoutes = Router()

aiRoutes.post("/chat", aiLimit, validate({ body: ChatBody }), AiController.chat)
aiRoutes.post(
  "/battle",
  aiLimit,
  validate({ body: BattleBody }),
  AiController.battle
)
aiRoutes.post(
  "/title",
  aiLimit,
  validate({ body: TitleBody }),
  AiController.title
)
aiRoutes.post(
  "/speech",
  aiLimit,
  validate({ body: SpeechBody }),
  AiController.speech
)
