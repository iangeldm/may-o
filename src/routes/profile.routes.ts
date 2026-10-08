import { Router } from "express"
import { profileController } from "@/controllers/profile.controller"

export const profileRoutes = Router()

profileRoutes.get("/", profileController.show)
