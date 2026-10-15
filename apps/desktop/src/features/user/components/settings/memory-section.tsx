"use client"

import { useActionState } from "react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { Switch } from "@/components/switch"
import { SITE } from "@/config/site"
import { formatRelativeDate } from "@/libs/format"
import type { Profile } from "@/types/profile"
import { updateMemory } from "../../actions/update-memory"
import { SettingDisclosure, SettingRow, SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"

/**
 * Lo que la IA recuerda de ti entre conversaciones: se escribe sola al
 * conversar; aquí se lee, se corrige, se borra o se apaga. El switch se guarda
 * al tocarlo, como todos los de Configuración.
 */
export function MemorySection({ profile }: { profile: Profile }) {
  const [result, formAction] = useActionState(updateMemory, {})
  const memory = result.fields?.memory ?? profile.memory

  return (
    <form action={formAction}>
      <TabSection
        title="Memoria"
        description={`${SITE.brand.name} anota lo importante de tus conversaciones (tus gustos, tu trabajo, tus proyectos) para no preguntártelo otra vez. Nunca guarda claves ni datos de pago.`}
      >
        <SettingsCard>
          <SettingRow
            asLabel
            title="Usar memoria"
            hint="Apagada, no la lee ni la actualiza."
          >
            <Switch
              name="enabled"
              defaultChecked={profile.memoryEnabled}
              onChange={(event) => event.currentTarget.form?.requestSubmit()}
            />
          </SettingRow>

          <SettingDisclosure
            title="Lo que recuerda"
            hint={
              profile.memoryUpdatedAt ? (
                <span suppressHydrationWarning>
                  Actualizada {formatRelativeDate(profile.memoryUpdatedAt)}
                </span>
              ) : undefined
            }
            summary={profile.memory ? undefined : "Vacía"}
          >
            <textarea
              // Al guardar o borrar vuelve con el valor nuevo del servidor.
              key={profile.memoryUpdatedAt ?? ""}
              name="memory"
              aria-label="Lo que recuerda"
              defaultValue={memory}
              maxLength={SITE.limits.personalization.memoryChars}
              rows={8}
              placeholder="Aún no recuerda nada. Se llena sola a medida que conversas."
              className="w-full resize-y rounded-lg bg-background px-3 py-2.5 font-mono text-xs leading-relaxed transition-colors outline-none placeholder:font-sans placeholder:text-muted-foreground focus:bg-muted"
            />
            <div className="flex justify-end gap-2">
              {profile.memory && (
                <button
                  type="submit"
                  name="intent"
                  value="clear"
                  className="h-10 rounded-lg px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                >
                  Borrar memoria
                </button>
              )}
              <SubmitButton>Guardar memoria</SubmitButton>
            </div>
          </SettingDisclosure>
        </SettingsCard>
        <FormMessage result={result} />
      </TabSection>
    </form>
  )
}
