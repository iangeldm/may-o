"use client"

import { type ComponentProps, useState } from "react"
import { EyeIcon, EyeOffIcon, type LucideIcon } from "lucide-react"

interface AuthFieldProps extends ComponentProps<"input"> {
  label: string
  /** El ícono dentro del campo, a la izquierda. */
  icon: LucideIcon
  hint?: string
}

/**
 * Un campo del acceso: etiqueta arriba, ícono dentro y, en las contraseñas,
 * un botón para verla. Más alto que los de Configuración: es lo único que hay
 * en la pantalla.
 */
export function AuthField({
  label,
  icon: Icon,
  hint,
  type = "text",
  id,
  name,
  ...props
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === "password"
  const inputId = id ?? `auth-${name}`

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      <div className="group flex h-12 items-center gap-3 rounded-xl bg-sidebar px-4 transition-colors focus-within:bg-muted hover:bg-muted/70">
        <Icon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground transition-colors group-focus-within:text-foreground"
        />
        <input
          id={inputId}
          name={name}
          type={isPassword && visible ? "text" : type}
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="-mr-2 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            {visible ? (
              <EyeOffIcon className="size-4" />
            ) : (
              <EyeIcon className="size-4" />
            )}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
