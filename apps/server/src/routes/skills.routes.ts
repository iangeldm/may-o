import { Router } from "express"
import { SkillsController } from "@/controllers/skills.controller"

/** /api/skills: las skills de quien llama. */
export const skillsRoutes = Router()

skillsRoutes.get("/", SkillsController.list)
skillsRoutes.get("/commands", SkillsController.commands)
skillsRoutes.get("/chat", SkillsController.chat)
