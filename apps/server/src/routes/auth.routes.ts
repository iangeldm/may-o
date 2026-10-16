import { Router } from "express"
import { AuthController } from "@/controllers/auth.controller"
import { requireUser } from "@/middlewares/auth.middleware"
import { validate } from "@/middlewares/validate.middleware"
import {
  DeviceApproveBody,
  DeviceCodeParams,
  DeviceDenyBody,
  DeviceStartBody,
  DeviceTokenBody,
  RefreshBody,
  SignInBody,
  SignUpBody
} from "@/validators/auth.schema"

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

// Entrar a `mayo` con el navegador (código de dispositivo).
authRoutes.post(
  "/device",
  validate({ body: DeviceStartBody }),
  AuthController.deviceStart
)
authRoutes.post(
  "/device/token",
  validate({ body: DeviceTokenBody }),
  AuthController.deviceToken
)
authRoutes.get(
  "/device/:userCode",
  validate({ params: DeviceCodeParams }),
  AuthController.devicePeek
)
authRoutes.post(
  "/device/approve",
  requireUser,
  validate({ body: DeviceApproveBody }),
  AuthController.deviceApprove
)
authRoutes.post(
  "/device/deny",
  requireUser,
  validate({ body: DeviceDenyBody }),
  AuthController.deviceDeny
)
