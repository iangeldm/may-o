"use client"

import { useActionState } from "react"
import { FormMessage } from "@/components/form/form-message"
import { Switch } from "@/components/switch"
import type { ActionResult } from "@/types/action-result"
import { SettingRow } from "./setting-rows"

interface AutoSaveSwitchProps {
  label: string
  hint: string
  /** El campo del formulario: la action lo lee como "on" si está prendido. */
  name: string
  defaultChecked: boolean
  action: (previous: ActionResult, formData: FormData) => Promise<ActionResult>
}

/** Una fila con un solo switch que se guarda al tocarlo (va en una `SettingsCard`). */
export function AutoSaveSwitch({
  label,
  hint,
  name,
  defaultChecked,
  action
}: AutoSaveSwitchProps) {
  const [result, formAction] = useActionState(action, {})

  return (
    <form
      action={formAction}
      className="bg-sidebar"
    >
      <SettingRow
        asLabel
        title={label}
        hint={hint}
      >
        <Switch
          name={name}
          defaultChecked={defaultChecked}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        />
      </SettingRow>
      <FormMessage
        result={result}
        className="mx-4 mb-3"
      />
    </form>
  )
}
