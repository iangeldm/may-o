import { Router } from "express"
import { AuthController } from "@/controllers/auth.controller"
import { validate } from "@/middlewares/validate.middleware"
import { RefreshBody, SignInBody, SignUpBody } from "@/validators/auth.schema"

/** /api/auth: la sesión (públicas: todavía no hay una). */
export const authRoutes = Router()

authRoutes.post(
  "/sign-in",
  validate({ body: SignInBody }),
  AuthController.signIn
)
authRoutes.post(
  "/sign-up",
  validate({ body: SignUpBody }),
  AuthController.signUp
)
authRoutes.post(
  "/refresh",
  validate({ body: RefreshBody }),
  AuthController.refresh
)
authRoutes.post("/sign-out", AuthController.signOut)
authRoutes.get("/google", AuthController.google)
authRoutes.get("/callback", AuthController.callback)
