"use client"

import { useActionState } from "react"
import {
  ArrowRightIcon,
  CircleCheckIcon,
  LockIcon,
  MailIcon,
  TerminalIcon
} from "lucide-react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import type { ActionResult } from "@/types/action-result"
import {
  approveCliWithGoogle,
  approveCliWithPassword,
  denyCliLogin
} from "../actions/cli-login"
import { AuthField } from "../components/auth/auth-field"
import { AuthShell } from "../components/auth/auth-shell"
import { GoogleIcon } from "../components/auth/google-button"

interface Request {
  userCode: string
  label: string
  createdAt: string
}

const OTHER = {
  question: "¿No tienes cuenta?",
  label: "Crear cuenta",
  href: SITE.routes.signUp
}

/**
 * /cli: autorizar `mayo` en una terminal. Se muestra el código y el equipo
 * para compararlos con lo que dice la terminal, y se entra otra vez: esa
 * sesión nueva es solo para la terminal.
 */
export function CliAuthorize({
  request,
  result: initial = {},
  canDeny = false,
  email
}: {
  /** `null`: no hay código (o venció): se pide escribirlo. */
  request: Request | null
  result?: ActionResult
  /** Hay sesión en este navegador para decir "no fui yo". */
  canDeny?: boolean
  email?: string
}) {
  const [result, formAction] = useActionState(approveCliWithPassword, initial)

  if (result.message) {
    return (
      <AuthShell
        title="mayo ya entró"
        subtitle="Puedes cerrar esta pestaña."
        other={OTHER}
      >
        <p className="flex items-start gap-3 rounded-xl bg-success/10 p-4 text-sm text-success">
          <CircleCheckIcon className="mt-0.5 size-4 shrink-0" />
          {result.message}
        </p>
      </AuthShell>
    )
  }

  if (!request) {
    return (
      <AuthShell
        title="Autorizar mayo"
        subtitle="Escribe el código que muestra la terminal."
        other={OTHER}
      >
        <FormMessage result={result} />
        <form
          method="get"
          action={SITE.routes.cli}
          className="flex flex-col gap-4"
        >
          <AuthField
            label="Código"
            icon={TerminalIcon}
            name="code"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            placeholder="ABCD-EFGH"
            required
          />
          <SubmitButton className="mt-2 h-12! rounded-xl!">
            Seguir
            <ArrowRightIcon className="size-4" />
          </SubmitButton>
        </form>
      </AuthShell>
    )
  }

  const when = request.createdAt
    ? new Intl.DateTimeFormat(SITE.site.locale, {
        timeStyle: "short"
      }).format(new Date(request.createdAt))
    : ""

  return (
    <AuthShell
      title="Autorizar mayo"
      subtitle="Revisa que el código sea el mismo de la terminal y entra para darle acceso a tu cuenta."
      other={OTHER}
    >
      <div className="flex flex-col gap-1 rounded-xl bg-sidebar p-4">
        <p className="font-mono text-2xl font-semibold tracking-[0.2em] tabular-nums">
          {request.userCode}
        </p>
        <p className="text-sm text-muted-foreground">
          {request.label || "Una terminal"}
          {when ? ` · lo pidió a las ${when}` : ""}
        </p>
      </div>

      <form action={approveCliWithGoogle}>
        <input
          type="hidden"
          name="userCode"
          value={request.userCode}
        />
        <SubmitButton
          variant="ghost"
          className="h-12! w-full rounded-xl! bg-sidebar text-foreground! hover:bg-muted"
        >
          <GoogleIcon />
          Autorizar con Google
        </SubmitButton>
      </form>

      <p className="text-center text-xs font-medium text-muted-foreground">
        o con tu correo
      </p>

      <form
        action={formAction}
        className="flex flex-col gap-4"
      >
        <input
          type="hidden"
          name="userCode"
          value={request.userCode}
        />
        <AuthField
          label="Correo"
          icon={MailIcon}
          name="email"
          type="email"
          defaultValue={result.fields?.email ?? email}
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
          Autorizar mayo
          <ArrowRightIcon className="size-4" />
        </SubmitButton>
      </form>

      {canDeny ? (
        <form
          action={denyCliLogin}
          className="text-center"
        >
          <input
            type="hidden"
            name="userCode"
            value={request.userCode}
          />
          <button
            type="submit"
            className="rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            No fui yo: cancelar este código
          </button>
        </form>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          ¿No lo pediste tú? Cierra esta página: el código vence solo en 10
          minutos.
        </p>
      )}
    </AuthShell>
  )
}
