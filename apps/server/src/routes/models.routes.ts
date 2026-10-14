import { Router } from "express"
import { z } from "zod"
import { ModelsController } from "@/controllers/models.controller"
import { validate } from "@/middlewares/validate.middleware"
import { modelId } from "@/validators/common.schema"

/** /api/models: la lista, y usar un modelo desde el equipo (Work). */
export const modelsRoutes = Router()

const ModelBody = z.object({ model: modelId })
// Las opciones de la llamada las revisa el proveedor (forma del AI SDK).
const StreamBody = z.object({ model: modelId, options: z.looseObject({}) })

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
modelsRoutes.post(
  "/stream",
  validate({ body: StreamBody }),
  ModelsController.stream
)
