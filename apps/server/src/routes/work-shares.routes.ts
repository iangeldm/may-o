import { Router } from "express"
import { WorkSharesController } from "@/controllers/work-shares.controller"
import { validate } from "@/middlewares/validate.middleware"
import { WorkShareBody, WorkShareParams } from "@/validators/work-shares.schema"

/** /api/work-shares: las conversaciones de Work que se comparten por enlace. */
export const workSharesRoutes = Router()

const byThread = validate({ params: WorkShareParams })

workSharesRoutes.get("/", WorkSharesController.list)
workSharesRoutes.get("/:threadId", byThread, WorkSharesController.find)
workSharesRoutes.put(
  "/:threadId",
  validate({ params: WorkShareParams, body: WorkShareBody }),
  WorkSharesController.save
)
workSharesRoutes.delete("/:threadId", byThread, WorkSharesController.remove)
