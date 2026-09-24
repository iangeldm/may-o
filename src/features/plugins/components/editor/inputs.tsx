import type { ComponentProps, ReactNode } from "react"

const BOX =
  "w-full rounded-lg bg-sidebar px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:bg-muted"

/** Etiqueta arriba y el campo debajo, con una pista opcional. */
export function Labeled({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  )
}

/** Campo de una línea (controlado). */
export function TextInput({
  className = "",
  ...props
}: ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={`${BOX} h-10 ${className}`}
    />
  )
}

/** Campo de varias líneas (controlado). */
export function TextArea({
  className = "",
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={`${BOX} resize-y py-2.5 leading-relaxed ${className}`}
    />
  )
}

/** Botones segmentados para elegir una opción (p. ej. la autenticación). */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-1 rounded-lg bg-sidebar p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className="rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-xs"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
