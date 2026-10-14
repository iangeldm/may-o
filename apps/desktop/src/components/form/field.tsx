import type { ComponentProps } from "react"

/**
 * Campo de formulario: etiqueta arriba e input (o textarea) debajo. Dentro de
 * una fila de Configuración (estante) va en papel (`surface="paper"`) y la
 * etiqueta puede quedar solo para lectores de pantalla.
 */
export function Field({
  label,
  hint,
  multiline = false,
  hideLabel = false,
  surface = "shelf",
  ...props
}: ComponentProps<"input"> & {
  label: string
  hint?: string
  multiline?: boolean
  hideLabel?: boolean
  surface?: "shelf" | "paper"
}) {
  const className = `w-full rounded-lg px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:bg-muted read-only:text-muted-foreground ${
    surface === "paper" ? "bg-background" : "bg-sidebar"
  }`

  return (
    <label className="flex flex-col gap-1.5">
      <span
        className={
          hideLabel ? "sr-only" : "text-xs font-medium text-muted-foreground"
        }
      >
        {label}
      </span>
      {multiline ? (
        <textarea
          name={props.name}
          defaultValue={props.defaultValue}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          rows={6}
          className={`${className} resize-y py-2.5 leading-relaxed`}
        />
      ) : (
        <input
          {...props}
          className={`${className} h-10`}
        />
      )}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  )
}
