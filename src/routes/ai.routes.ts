import { Router } from "express"
import { battleController } from "@/controllers/battle.controller"
import { chatController } from "@/controllers/chat.controller"
import { speechController } from "@/controllers/speech.controller"
import { titleController } from "@/controllers/title.controller"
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

aiRoutes.post(
  "/chat",
  aiLimit,
  validate({ body: ChatBody }),
  chatController.answer
)
aiRoutes.post(
  "/battle",
  aiLimit,
  validate({ body: BattleBody }),
  battleController.answer
)
aiRoutes.post(
  "/title",
  aiLimit,
  validate({ body: TitleBody }),
  titleController.write
)
aiRoutes.post(
  "/speech",
  aiLimit,
  validate({ body: SpeechBody }),
  speechController.speak
)
