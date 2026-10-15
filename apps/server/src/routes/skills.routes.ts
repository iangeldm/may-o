import { Router } from "express"
import { SkillsController } from "@/controllers/skills.controller"
import { hubLimit } from "@/middlewares/rate-limit.middleware"
import { validate } from "@/middlewares/validate.middleware"
import { IdParams } from "@/validators/common.schema"
import { HubInstallBody, HubSourceBody } from "@/validators/skills.schema"

/** /api/skills: las skills de quien llama. */
export const skillsRoutes = Router()

skillsRoutes.get("/", SkillsController.list)
skillsRoutes.get("/commands", SkillsController.commands)
skillsRoutes.get("/chat", SkillsController.chat)

// Skills Hub: bajar, revisar e instalar skills de GitHub o de una URL.
skillsRoutes.get("/hub", SkillsController.hubList)
skillsRoutes.post(
  "/hub/browse",
  hubLimit,
  validate({ body: HubSourceBody }),
  SkillsController.hubBrowse
)
skillsRoutes.post(
  "/hub/review",
  hubLimit,
  validate({ body: HubSourceBody }),
  SkillsController.hubReview
)
skillsRoutes.post(
  "/hub/install",
  hubLimit,
  validate({ body: HubInstallBody }),
  SkillsController.hubInstall
)
skillsRoutes.delete(
  "/hub/:id",
  validate({ params: IdParams }),
  SkillsController.hubRemove
)
