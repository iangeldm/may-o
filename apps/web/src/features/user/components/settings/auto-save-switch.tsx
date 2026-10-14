"use client"

import { useActionState } from "react"
import { FormMessage } from "@/components/form/form-message"
import { Switch } from "@/components/switch"
import type { ActionResult } from "@/types/action-result"
import { TabSection } from "./tab-section"

interface AutoSaveSwitchProps {
  title: string
  label: string
  hint: string
  /** El campo del formulario: la action lo lee como "on" si está prendido. */
  name: string
  defaultChecked: boolean
  action: (previous: ActionResult, formData: FormData) => Promise<ActionResult>
}

/** Una sección con un solo switch que se guarda al tocarlo. */
export function AutoSaveSwitch({
  title,
  label,
  hint,
  name,
  defaultChecked,
  action
}: AutoSaveSwitchProps) {
  const [result, formAction] = useActionState(action, {})

  return (
    <TabSection title={title}>
      <form
        action={formAction}
        className="flex flex-col gap-3"
      >
        <label className="flex cursor-pointer items-center gap-4 rounded-xl bg-sidebar p-4">
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-sm font-medium">{label}</span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </span>
          </span>
          <Switch
            name={name}
            defaultChecked={defaultChecked}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          />
        </label>
        <FormMessage result={result} />
      </form>
    </TabSection>
  )
}
