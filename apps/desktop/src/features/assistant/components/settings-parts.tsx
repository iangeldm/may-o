"use client"

import type { ReactNode } from "react"
import { Switch } from "@/components/switch"

/* Las piezas de Configuración → Escritorio y → Asistente. */

/** Un grupo: título, para qué sirve y sus ajustes juntos en una tarjeta. */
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
    <section className="flex flex-col gap-3">
      <div className="px-1">
        <h3 className="text-sm font-semibold">{title}</h3>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-pretty text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-4 rounded-2xl bg-sidebar p-4">
        {children}
      </div>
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
      className={`flex cursor-pointer items-center justify-between gap-4 text-sm font-medium ${disabled ? "opacity-40" : ""}`}
    >
      <span className="flex flex-col gap-0.5">
        {label}
        {hint && (
          <span className="text-xs leading-relaxed font-normal text-muted-foreground">
            {hint}
          </span>
        )}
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
        className="h-9 cursor-pointer rounded-lg bg-background px-3 outline-none focus:bg-muted disabled:opacity-40"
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
