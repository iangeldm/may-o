"use client"

import { useActionState } from "react"
import { Field } from "@/components/form/field"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { SITE } from "@/config/site"
import { EFFORTS } from "@/libs/ai/efforts"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import type { Profile } from "@/types/profile"
import { updatePreferences } from "../../actions/update-preferences"
import { MemorySection } from "./memory-section"
import { SettingDisclosure, SettingRow, SettingsCard } from "./setting-rows"
import { TabSection } from "./tab-section"

/**
 * Personalización: sobre ti, instrucciones, los valores por defecto del chat y
 * la memoria. Un solo formulario: las filas cerradas siguen montadas, así sus
 * campos se envían aunque no se abran.
 */
export function PersonalizationTab({
  profile,
  models
}: {
  profile: Profile
  models: ModelInfo[]
}) {
  const [result, formAction] = useActionState(updatePreferences, {})

  return (
    <>
      <form
        action={formAction}
        className="flex flex-col gap-8"
      >
        <TabSection
          title="Sobre ti"
          description="La IA lo tiene en cuenta en cada conversación. Todo es opcional."
        >
          <SettingsCard>
            <SettingDisclosure
              title="Cómo te llamo"
              summary={profile.nickname || "Sin definir"}
            >
              <Field
                label="¿Cómo quieres que te llame?"
                hideLabel
                surface="paper"
                name="nickname"
                defaultValue={profile.nickname}
                placeholder="Ej: Angel"
                maxLength={SITE.limits.personalization.nicknameMaxLength}
              />
            </SettingDisclosure>
            <SettingDisclosure
              title="A qué te dedicas"
              summary={profile.occupation || "Sin definir"}
            >
              <Field
                label="¿A qué te dedicas?"
                hideLabel
                surface="paper"
                name="occupation"
                defaultValue={profile.occupation}
                placeholder="Ej: Estudiante de ingeniería"
                maxLength={SITE.limits.personalization.occupationMaxLength}
              />
            </SettingDisclosure>
            <SettingDisclosure
              title="Más sobre ti"
              hint="Intereses, en qué estás trabajando."
              summary={filled(profile.about)}
            >
              <Field
                label="Más sobre ti"
                hideLabel
                surface="paper"
                name="about"
                defaultValue={profile.about}
                placeholder="Intereses, en qué estás trabajando, lo que quieras que sepa."
                maxLength={SITE.limits.personalization.textMaxLength}
                multiline
              />
            </SettingDisclosure>
          </SettingsCard>
        </TabSection>

        <TabSection
          title="Cómo responde"
          description="Tono, formato y con qué empieza cada conversación (también se cambia desde el cuadro de texto)."
        >
          <SettingsCard>
            <SettingDisclosure
              title="Instrucciones personalizadas"
              hint="Tono, formato, largo…"
              summary={filled(profile.systemPrompt)}
            >
              <Field
                label="Instrucciones personalizadas"
                hideLabel
                surface="paper"
                name="systemPrompt"
                defaultValue={profile.systemPrompt}
                placeholder="Ej: Respóndeme con ejemplos cortos y en español."
                maxLength={SITE.limits.personalization.textMaxLength}
                multiline
              />
            </SettingDisclosure>

            <SettingRow title="Modelo por defecto">
              <label className="w-64 max-w-full">
                <span className="sr-only">Modelo por defecto</span>
                <select
                  name="defaultModel"
                  defaultValue={profile.defaultModel}
                  className="h-9 w-full cursor-pointer truncate rounded-lg bg-background px-3 text-sm outline-none focus:bg-muted"
                >
                  {models.map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                    >
                      {model.name} ·{" "}
                      {findProvider(model.source)?.name ?? model.source}
                    </option>
                  ))}
                </select>
              </label>
            </SettingRow>

            <SettingRow
              title="Esfuerzo de razonamiento"
              hint="Solo en los modelos que razonan."
            >
              <fieldset className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
                <legend className="sr-only">
                  Esfuerzo de razonamiento por defecto
                </legend>
                {EFFORTS.map((effort) => (
                  <label
                    key={effort.value}
                    className="flex h-8 cursor-pointer items-center justify-center rounded-md px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-background has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-foreground dark:has-checked:bg-foreground/15 dark:has-checked:shadow-none"
                  >
                    <input
                      type="radio"
                      name="defaultEffort"
                      value={effort.value}
                      defaultChecked={profile.defaultEffort === effort.value}
                      className="sr-only"
                    />
                    {effort.label}
                  </label>
                ))}
              </fieldset>
            </SettingRow>
          </SettingsCard>
        </TabSection>

        <div className="flex flex-col gap-3">
          <FormMessage result={result} />
          <SubmitButton className="self-end">Guardar preferencias</SubmitButton>
        </div>
      </form>

      {/* Otro formulario: la memoria se guarda por separado. */}
      <MemorySection profile={profile} />
    </>
  )
}

/** Lo que se ve cerrado: si ya escribió algo, el principio; si no, "Vacío". */
function filled(text: string) {
  return text.trim() || "Vacío"
}
