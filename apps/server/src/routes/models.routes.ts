import { Router } from "express"
import { z } from "zod"
import { ModelsController } from "@/controllers/models.controller"
import { aiLimit } from "@/middlewares/rate-limit.middleware"
import { validate } from "@/middlewares/validate.middleware"
import { modelId } from "@/validators/common.schema"

/** /api/models: la lista, y usar un modelo desde el equipo (Work). */
export const modelsRoutes = Router()

const ModelBody = z.object({ model: modelId })
// Las opciones de la llamada las revisa el proveedor (forma del AI SDK).
const StreamBody = z.object({ model: modelId, options: z.looseObject({}) })
const ImageBody = z.object({
  model: modelId,
  prompt: z.string().trim().min(3).max(4000),
  aspectRatio: z.enum(["1:1", "16:9", "9:16", "4:3", "3:4"]).default("1:1")
})

modelsRoutes.get("/", ModelsController.list)
modelsRoutes.post(
  "/check",
  validate({ body: ModelBody }),
  ModelsController.check
)
/*
 * Sin `aiLimit`: un turno de Work encadena hasta 40 pasos seguidos (cada uno
 * es una llamada). Lo cubre el límite general y el de gasto de cada paso.
 */
// Una imagen cuesta más que un paso: con el límite por minuto de la IA.
modelsRoutes.post(
  "/image",
  aiLimit,
  validate({ body: ImageBody }),
  ModelsController.image
)
modelsRoutes.post(
  "/stream",
  validate({ body: StreamBody }),
  ModelsController.stream
)
