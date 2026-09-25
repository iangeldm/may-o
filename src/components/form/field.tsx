import type { ComponentProps } from "react"

/** Campo de formulario: etiqueta arriba e input (o textarea) debajo. */
export function Field({
  label,
  hint,
  multiline = false,
  ...props
}: ComponentProps<"input"> & {
  label: string
  hint?: string
  multiline?: boolean
}) {
  const className =
    "w-full rounded-lg bg-sidebar px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:bg-muted read-only:text-muted-foreground"

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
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
