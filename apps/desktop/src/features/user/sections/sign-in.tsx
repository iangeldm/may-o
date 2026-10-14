"use client"

import { useActionState } from "react"
import { ArrowRightIcon, LockIcon, MailIcon } from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { signIn } from "../actions/sign-in"
import { AuthField } from "../components/auth/auth-field"
import { AuthShell } from "../components/auth/auth-shell"
import { GoogleButton } from "../components/auth/google-button"

export function SignIn({ googleError = false }: { googleError?: boolean }) {
  const [result, formAction] = useActionState(signIn, {
    error: googleError ? "No pudimos entrar con Google. Intenta de nuevo." : ""
  })

  return (
    <AuthShell
      title="Bienvenido de nuevo"
      subtitle="Tus conversaciones y tus modelos te esperan."
      other={{
        question: "¿No tienes cuenta?",
        label: "Crear cuenta",
        href: SITE.routes.signUp
      }}
    >
      <GoogleButton />

      <p className="text-center text-xs font-medium text-muted-foreground">
        o con tu correo
      </p>

      <form
        action={formAction}
        className="flex flex-col gap-4"
      >
        <AuthField
          label="Correo"
          icon={MailIcon}
          name="email"
          type="email"
          defaultValue={result.fields?.email}
          autoComplete="email"
          placeholder="tu@correo.com"
          required
        />
        <AuthField
          label="Contraseña"
          icon={LockIcon}
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Tu contraseña"
          required
        />
        <FormMessage result={result} />
        <SubmitButton className="mt-2 h-12! rounded-xl!">
          Iniciar sesión
          <ArrowRightIcon className="size-4" />
        </SubmitButton>
      </form>
    </AuthShell>
  )
}
