import { Router } from "express"
import { modelsController } from "@/controllers/models.controller"

export const modelsRoutes = Router()

modelsRoutes.get("/", modelsController.list)
