"use client"

import { useActionState } from "react"
import { Field } from "@/components/form/field"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"
import { signOut } from "../../actions/sign-out"
import { updateName } from "../../actions/update-name"
import { updateUsername } from "../../actions/update-username"
import { TabSection } from "./tab-section"
import { ThemeTabs } from "./theme-tabs"

/** General: nombre, @usuario, correo, tema y sesión. */
export function GeneralTab({ profile }: { profile: Profile }) {
  const [result, formAction] = useActionState(updateName, {})
  const [usernameResult, usernameAction] = useActionState(updateUsername, {})

  return (
    <>
      <TabSection title="Perfil">
        <form
          action={formAction}
          className="flex flex-col gap-4"
        >
          <Field
            label="Nombre"
            name="fullName"
            defaultValue={profile.fullName}
            autoComplete="name"
            maxLength={SITE.limits.account.nameMaxLength}
          />
          <Field
            label="Correo"
            defaultValue={profile.email}
            readOnly
          />
          <FormMessage result={result} />
          <SubmitButton className="self-end">Guardar</SubmitButton>
        </form>
      </TabSection>

      <TabSection
        title="Nombre de usuario"
        description={`Empieza con @. De ${SITE.limits.account.usernameMinLength} a ${SITE.limits.account.usernameMaxLength} letras, números o _.`}
      >
        <form
          action={usernameAction}
          className="flex flex-col gap-4"
        >
          <Field
            label="Usuario"
            name="username"
            defaultValue={
              usernameResult.fields?.username ??
              (profile.username ? `@${profile.username}` : "")
            }
            placeholder="@tu_usuario"
            autoComplete="username"
            spellCheck={false}
            maxLength={SITE.limits.account.usernameMaxLength + 1}
            required
          />
          <FormMessage result={usernameResult} />
          <SubmitButton className="self-end">Guardar usuario</SubmitButton>
        </form>
      </TabSection>

      <TabSection
        title="Tema"
        description="Sistema sigue el modo de tu equipo."
      >
        <ThemeTabs />
      </TabSection>

      <TabSection
        title="Sesión"
        description={`Entraste como ${profile.email}.`}
      >
        <form action={signOut}>
          <SubmitButton>Cerrar sesión</SubmitButton>
        </form>
      </TabSection>
    </>
  )
}
