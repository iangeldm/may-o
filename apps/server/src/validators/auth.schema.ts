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
