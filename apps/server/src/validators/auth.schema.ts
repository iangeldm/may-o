import { z } from "zod"
import { checkbox, formText } from "./common.schema"

/* Iniciar sesión, crear la cuenta y renovar la sesión. */

export const SignInBody = z.object({ email: formText, password: formText })

export const SignUpBody = z.object({
  fullName: formText,
  email: formText,
  password: formText,
  acceptTerms: checkbox
})

export const RefreshBody = z.object({
  refreshToken: z.string("Tu sesión terminó.").min(1).max(2000)
})

/* Entrar a `mayo` (la terminal) con el navegador. */

export const DeviceStartBody = z.object({
  /** Qué equipo lo pide («mayo en DESKTOP-1»): se muestra en la web. */
  label: z.string().trim().max(80).default("")
})

export const DeviceTokenBody = z.object({
  deviceCode: z.string("Falta el código.").min(20).max(200)
})

export const DeviceCodeParams = z.object({
  userCode: z.string().min(1).max(20)
})

export const DeviceApproveBody = z.object({
  userCode: z.string("Falta el código.").min(1).max(20),
  /** De la sesión nueva (su token va como Bearer). */
  refreshToken: z.string("Tu sesión terminó.").min(1).max(2000),
  expiresAt: z.number().int().positive()
})

export const DeviceDenyBody = z.object({
  userCode: z.string("Falta el código.").min(1).max(20)
})
