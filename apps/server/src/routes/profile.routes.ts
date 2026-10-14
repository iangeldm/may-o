import { Router } from "express"
import { ProfileController } from "@/controllers/profile.controller"
import { validate } from "@/middlewares/validate.middleware"
import {
  HiddenModelsBody,
  MemoryBody,
  ModelFilterBody,
  ModelVisibilityBody,
  NameBody,
  PreferencesBody,
  UsernameBody
} from "@/validators/account.schema"

/** /api/profile: el perfil y sus formularios de Configuración. */
export const profileRoutes = Router()

profileRoutes.get("/", ProfileController.show)
profileRoutes.patch(
  "/name",
  validate({ body: NameBody }),
  ProfileController.name
)
profileRoutes.patch(
  "/username",
  validate({ body: UsernameBody }),
  ProfileController.username
)
profileRoutes.patch(
  "/preferences",
  validate({ body: PreferencesBody }),
  ProfileController.preferences
)
profileRoutes.patch(
  "/memory",
  validate({ body: MemoryBody }),
  ProfileController.memory
)
profileRoutes.patch(
  "/hidden-models",
  validate({ body: HiddenModelsBody }),
  ProfileController.hiddenModels
)
profileRoutes.patch(
  "/model-filter",
  validate({ body: ModelFilterBody }),
  ProfileController.modelFilter
)
profileRoutes.patch(
  "/model-visibility",
  validate({ body: ModelVisibilityBody }),
  ProfileController.modelVisibility
)
