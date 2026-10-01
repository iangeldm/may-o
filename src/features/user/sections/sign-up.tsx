"use client"

import { useActionState } from "react"
import {
  ArrowRightIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  UserIcon
} from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { signUp } from "../actions/sign-up"
import { AuthField } from "../components/auth/auth-field"
import { AuthShell } from "../components/auth/auth-shell"
import { GoogleButton } from "../components/auth/google-button"
import { LegalLinks } from "../components/auth/legal-links"

export function SignUp() {
  const [result, formAction] = useActionState(signUp, {})

  return (
    <AuthShell
      title="Crea tu cuenta"
      subtitle="Guarda tus conversaciones y úsalas desde cualquier equipo."
      other={{
        question: "¿Ya tienes cuenta?",
        label: "Iniciar sesión",
        href: SITE.routes.signIn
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
          label="Nombre"
          icon={UserIcon}
          name="fullName"
          defaultValue={result.fields?.fullName}
          autoComplete="name"
          placeholder="Cómo quieres que te llamemos"
          required
        />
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
          autoComplete="new-password"
          placeholder={`Mínimo ${SITE.limits.account.passwordMinLength} caracteres`}
          minLength={SITE.limits.account.passwordMinLength}
          required
        />

        <label className="group mt-1 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-muted-foreground">
          <span className="relative mt-0.5 grid size-5 shrink-0 place-items-center">
            <input
              type="checkbox"
              name="acceptTerms"
              required
              className="peer size-5 cursor-pointer appearance-none rounded-md bg-muted transition-colors checked:bg-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            />
            <CheckIcon
              aria-hidden
              className="pointer-events-none absolute size-3.5 text-background opacity-0 transition-opacity peer-checked:opacity-100"
            />
          </span>
          <span>
            Tengo {SITE.legal.minAge} años o más, acepto <LegalLinks /> y
            autorizo el tratamiento de mis datos.
          </span>
        </label>

        <FormMessage result={result} />
        <SubmitButton className="mt-2 h-12! rounded-xl!">
          Crear cuenta
          <ArrowRightIcon className="size-4" />
        </SubmitButton>
      </form>
    </AuthShell>
  )
}
