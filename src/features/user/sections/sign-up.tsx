"use client"

import { useActionState } from "react"
import Link from "next/link"
import { SITE } from "@/config/site"
import { signUp } from "../actions/sign-up"
import { AuthShell } from "../components/auth/auth-shell"
import { GoogleButton } from "../components/auth/google-button"
import { Field } from "../components/forms/field"
import { FormMessage } from "../components/forms/form-message"
import { SubmitButton } from "../components/forms/submit-button"

/** Registro: Google o nombre, correo y contraseña. */
export function SignUp() {
  const [result, formAction] = useActionState(signUp, {})

  return (
    <AuthShell
      title="Crea tu cuenta"
      subtitle="Guarda tus conversaciones y úsalas desde cualquier equipo."
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link
            href={SITE.routes.signIn}
            className="font-medium text-foreground underline underline-offset-4"
          >
            Inicia sesión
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
          label="Nombre"
          name="fullName"
          defaultValue={result.fields?.fullName}
          autoComplete="name"
          placeholder="Cómo quieres que te llamemos"
          required
        />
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
          autoComplete="new-password"
          minLength={SITE.limits.account.passwordMinLength}
          hint={`Mínimo ${SITE.limits.account.passwordMinLength} caracteres.`}
          required
        />
        <FormMessage result={result} />
        <SubmitButton>Crear cuenta</SubmitButton>
      </form>
    </AuthShell>
  )
}
