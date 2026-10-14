"use client"

import { useActionState } from "react"
import { FormMessage } from "@/components/form/form-message"
import { SubmitButton } from "@/components/form/submit-button"
import { Switch } from "@/components/switch"
import { SITE } from "@/config/site"
import { formatRelativeDate } from "@/libs/format"
import type { Profile } from "@/types/profile"
import { updateMemory } from "../../actions/update-memory"
import { TabSection } from "./tab-section"

/**
 * Lo que la IA recuerda de ti entre conversaciones: se escribe sola al
 * conversar; aquí se lee, se corrige, se borra o se apaga.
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
        <label className="flex items-center justify-between gap-4 rounded-xl bg-sidebar p-4">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Usar memoria</span>
            <span className="text-xs text-muted-foreground">
              Apagada, no la lee ni la actualiza.
            </span>
          </span>
          <Switch
            name="enabled"
            defaultChecked={profile.memoryEnabled}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
            Lo que recuerda
            {profile.memoryUpdatedAt && (
              <span
                suppressHydrationWarning
                className="font-normal"
              >
                Actualizada {formatRelativeDate(profile.memoryUpdatedAt)}
              </span>
            )}
          </span>
          <textarea
            // Al guardar o borrar vuelve con el valor nuevo del servidor.
            key={profile.memoryUpdatedAt ?? ""}
            name="memory"
            defaultValue={memory}
            maxLength={SITE.limits.personalization.memoryChars}
            rows={8}
            placeholder="Aún no recuerda nada. Se llena sola a medida que conversas."
            className="w-full resize-y rounded-lg bg-sidebar px-3 py-2.5 font-mono text-xs leading-relaxed transition-colors outline-none placeholder:font-sans placeholder:text-muted-foreground focus:bg-muted"
          />
        </label>

        <FormMessage result={result} />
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
      </TabSection>
    </form>
  )
}
