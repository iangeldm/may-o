import { Router } from "express"
import { AccountController } from "@/controllers/account.controller"
import { validate } from "@/middlewares/validate.middleware"
import {
  ProviderKeyBody,
  ProviderParams,
  RoutineBody,
  ScopeParams,
  SpendLimitBody,
  UsageBody
} from "@/validators/account.schema"
import { IdParams } from "@/validators/common.schema"

/** Claves, gasto, uso, archivos enviados, voces y rutinas de voz. */
export const accountRoutes = Router()

accountRoutes.put(
  "/provider-keys/:provider",
  validate({ params: ProviderParams, body: ProviderKeyBody }),
  AccountController.saveProviderKey
)
accountRoutes.delete(
  "/provider-keys/:provider",
  validate({ params: ProviderParams }),
  AccountController.removeProviderKey
)

accountRoutes.get("/spend-limits", AccountController.spendLimits)
accountRoutes.put(
  "/spend-limits",
  validate({ body: SpendLimitBody }),
  AccountController.saveSpendLimit
)
accountRoutes.delete(
  "/spend-limits/:scope",
  validate({ params: ScopeParams }),
  AccountController.removeSpendLimit
)

accountRoutes.get("/usage", AccountController.usage)
accountRoutes.get("/usage/work", AccountController.workUsage)
accountRoutes.post(
  "/usage",
  validate({ body: UsageBody }),
  AccountController.recordUsage
)
accountRoutes.get("/sent-files", AccountController.sentFiles)
accountRoutes.get("/voices", AccountController.voices)

accountRoutes.get("/routines", AccountController.routines)
accountRoutes.post(
  "/routines",
  validate({ body: RoutineBody }),
  AccountController.saveRoutine
)
accountRoutes.put(
  "/routines/:id",
  validate({ params: IdParams, body: RoutineBody }),
  AccountController.saveRoutine
)
accountRoutes.delete(
  "/routines/:id",
  validate({ params: IdParams }),
  AccountController.removeRoutine
)
