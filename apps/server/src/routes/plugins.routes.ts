import { Router } from "express"
import { PluginsController } from "@/controllers/plugins.controller"
import { validate } from "@/middlewares/validate.middleware"
import { IdParams } from "@/validators/common.schema"
import {
  InstallBody,
  ReviewBody,
  SavePluginBody,
  SlugParams
} from "@/validators/extensions.schema"

/** /api/plugins: las extensiones (marketplace, editor y revisión). */
export const pluginsRoutes = Router()

const byId = validate({ params: IdParams })

pluginsRoutes.get("/", PluginsController.list)
pluginsRoutes.post(
  "/",
  validate({ body: SavePluginBody }),
  PluginsController.save
)
pluginsRoutes.get("/review", PluginsController.reviewQueue)
pluginsRoutes.get(
  "/:slug",
  validate({ params: SlugParams }),
  PluginsController.show
)
pluginsRoutes.delete("/:id", byId, PluginsController.delete)
pluginsRoutes.post("/:id/submit", byId, PluginsController.submit)
pluginsRoutes.post(
  "/:id/review",
  validate({ params: IdParams, body: ReviewBody }),
  PluginsController.review
)
pluginsRoutes.post(
  "/:id/install",
  validate({ params: IdParams, body: InstallBody }),
  PluginsController.install
)
pluginsRoutes.delete("/:id/install", byId, PluginsController.uninstall)
