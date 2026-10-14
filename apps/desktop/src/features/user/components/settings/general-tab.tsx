"use client"

import { useActionState, useSyncExternalStore } from "react"
import { LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { Field } from "@/components/form/field"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"
import { signOut } from "../../actions/sign-out"
import { updateName } from "../../actions/update-name"
import { updateUsername } from "../../actions/update-username"
import { SettingDisclosure, SettingRow, SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"

const THEMES = [
  { value: "system", label: "Sistema", icon: MonitorIcon },
  { value: "light", label: "Claro", icon: SunIcon },
  { value: "dark", label: "Oscuro", icon: MoonIcon }
]

// El tema solo se conoce en el navegador: en el servidor no se marca ninguno.
const subscribe = () => () => {}

/** General: nombre, @usuario, correo, tema y sesión. */
export function GeneralTab({ profile }: { profile: Profile }) {
  const [result, formAction] = useActionState(updateName, {})
  const [usernameResult, usernameAction] = useActionState(updateUsername, {})

  return (
    <>
      <TabSection title="Perfil">
        <SettingsCard>
          <SettingDisclosure
            title="Nombre"
            summary={profile.fullName || "Sin nombre"}
          >
            <form
              action={formAction}
              className="flex flex-col gap-3"
            >
              <Field
                label="Nombre"
                hideLabel
                surface="paper"
                name="fullName"
                defaultValue={result.fields?.fullName ?? profile.fullName}
                autoComplete="name"
                maxLength={SITE.limits.account.nameMaxLength}
              />
              <FormMessage result={result} />
              <SubmitButton className="self-end">Guardar</SubmitButton>
            </form>
          </SettingDisclosure>

          <SettingDisclosure
            title="Nombre de usuario"
            summary={profile.username ? `@${profile.username}` : "Sin elegir"}
          >
            <form
              action={usernameAction}
              className="flex flex-col gap-3"
            >
              <Field
                label="Usuario"
                hideLabel
                surface="paper"
                hint={`Empieza con @. De ${SITE.limits.account.usernameMinLength} a ${SITE.limits.account.usernameMaxLength} letras, números o _.`}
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
          </SettingDisclosure>

          <SettingRow
            title="Correo"
            hint="Con él entras. No se puede cambiar."
          >
            <span className="truncate text-sm text-muted-foreground">
              {profile.email}
            </span>
          </SettingRow>
        </SettingsCard>
      </TabSection>

      <TabSection title="Apariencia">
        <SettingsCard>
          <SettingRow
            title="Tema"
            hint="Sistema sigue el modo de tu equipo."
          >
            <ThemeTabs />
          </SettingRow>
        </SettingsCard>
      </TabSection>

      <TabSection title="Sesión">
        <SettingsCard>
          <SettingRow
            title="Cerrar sesión"
            hint={`Entraste como ${profile.email}.`}
          >
            <form action={signOut}>
              <SubmitButton
                variant="ghost"
                className="h-9! bg-background"
              >
                <LogOutIcon className="size-4" />
                Salir
              </SubmitButton>
            </form>
          </SettingRow>
        </SettingsCard>
      </TabSection>
    </>
  )
}

/** Sistema, Claro u Oscuro: lo guarda next-themes en el navegador. */
function ThemeTabs() {
  const { theme, setTheme } = useTheme()
  const isClient = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )

  return (
    <div
      role="radiogroup"
      aria-label="Tema"
      className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5"
    >
      {THEMES.map(({ value, label, icon: Icon }) => {
        const active = isClient && theme === value

        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors ${
              active
                ? "bg-background text-foreground shadow-xs dark:bg-foreground/15 dark:shadow-none"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
