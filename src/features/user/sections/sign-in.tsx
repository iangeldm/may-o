"use client"

import { useActionState } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"
import { signIn } from "../actions/sign-in"
import { AuthShell } from "../components/auth/auth-shell"
import { GoogleButton } from "../components/auth/google-button"
import { Field } from "../components/forms/field"
import { FormMessage } from "../components/forms/form-message"
import { SubmitButton } from "../components/forms/submit-button"

/** Inicio de sesión: Google o correo y contraseña. */
export function SignIn({ googleError = false }: { googleError?: boolean }) {
  const [result, formAction] = useActionState(signIn, {
    error: googleError ? "No pudimos entrar con Google. Intenta de nuevo." : ""
  })

  return (
    <AuthShell
      title="Inicia sesión"
      subtitle="Tus conversaciones y tu clave te esperan."
      footer={
        <>
          ¿No tienes cuenta?{" "}
          <Link
            href={SITE.routes.signUp}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Regístrate
          </Link>
        </>
      }
    >
      <GoogleButton />

      <p className="text-center text-xs text-muted-foreground">
        o con tu correo
      </p>

      <form
        action={formAction}
        className="flex flex-col gap-4"
      >
        <Field
          label="Correo"
          name="email"
          type="email"
          defaultValue={result.fields?.email}
          autoComplete="email"
          placeholder="tu@correo.com"
          required
        />
        <Field
          label="Contraseña"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <FormMessage result={result} />
        <SubmitButton>Iniciar sesión</SubmitButton>
      </form>
    </AuthShell>
  )
}
