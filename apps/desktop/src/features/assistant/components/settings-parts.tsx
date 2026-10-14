"use client"

import type { ReactNode } from "react"
import { Switch } from "@/components/switch"

/* Las piezas de Configuración → Escritorio y → Asistente. */

export function Section({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  )
}

export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange
}: {
  label: string
  /** Una línea debajo, cuando el nombre no basta. */
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label
      className={`flex items-center justify-between gap-4 text-sm ${disabled ? "opacity-40" : ""}`}
    >
      <span className="flex flex-col gap-0.5">
        {label}
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </span>
      <Switch
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

/** Una opción entre pocas (lista desplegable a la derecha). */
export function Choice<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  disabled?: boolean
  onChange: (value: T) => void
}) {
  return (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span className={disabled ? "opacity-40" : ""}>{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as T)}
        className="h-9 rounded-lg bg-muted/60 px-3 disabled:opacity-40"
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
