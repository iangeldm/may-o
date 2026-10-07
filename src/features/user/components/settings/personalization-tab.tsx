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
import { TabSection } from "./tab-section"

/** Personalización: sobre ti, instrucciones, los valores por defecto del chat y la memoria. */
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
          <Field
            label="¿Cómo quieres que te llame?"
            name="nickname"
            defaultValue={profile.nickname}
            placeholder="Ej: Angel"
            maxLength={SITE.limits.personalization.nicknameMaxLength}
          />
          <Field
            label="¿A qué te dedicas?"
            name="occupation"
            defaultValue={profile.occupation}
            placeholder="Ej: Estudiante de ingeniería"
            maxLength={SITE.limits.personalization.occupationMaxLength}
          />
          <Field
            label="Más sobre ti"
            name="about"
            defaultValue={profile.about}
            placeholder="Intereses, en qué estás trabajando, lo que quieras que sepa."
            maxLength={SITE.limits.personalization.textMaxLength}
            multiline
          />
        </TabSection>

        <TabSection
          title="Instrucciones"
          description="Cómo quieres que responda la IA: tono, formato, largo…"
        >
          <Field
            label="Instrucciones personalizadas"
            name="systemPrompt"
            defaultValue={profile.systemPrompt}
            placeholder="Ej: Respóndeme con ejemplos cortos y en español."
            maxLength={SITE.limits.personalization.textMaxLength}
            multiline
          />
        </TabSection>

        <TabSection
          title="Al empezar una conversación"
          description="Puedes cambiarlos en cualquier momento desde el cuadro de texto."
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Modelo por defecto
            </span>
            <select
              name="defaultModel"
              defaultValue={profile.defaultModel}
              className="h-10 w-full cursor-pointer rounded-lg bg-sidebar px-3 text-sm outline-none focus:bg-muted"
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

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs font-medium text-muted-foreground">
              Esfuerzo de razonamiento por defecto
            </legend>
            <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
              {EFFORTS.map((effort) => (
                <label
                  key={effort.value}
                  className="flex h-8 cursor-pointer items-center justify-center rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground has-checked:bg-background has-checked:text-foreground has-checked:shadow-xs"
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
            </div>
          </fieldset>
        </TabSection>

        <FormMessage result={result} />
        <SubmitButton className="self-end">Guardar preferencias</SubmitButton>
      </form>

      {/* Otro formulario: la memoria se guarda por separado. */}
      <MemorySection profile={profile} />
    </>
  )
}
