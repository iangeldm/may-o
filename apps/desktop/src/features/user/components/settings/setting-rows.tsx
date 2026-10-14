"use client"

import { type ReactNode, useId, useState } from "react"
import { ChevronDownIcon } from "lucide-react"
import { cn } from "@/libs/utils"

/*
 * Las piezas de cada sección de Configuración: una tarjeta (estante) con
 * filas unidas, separadas por una costura de 2px del papel de fondo (tinte,
 * nunca una línea). Cada fila es un ajuste: nombre y pista a la izquierda,
 * el control a la derecha; o un acordeón que guarda el formulario.
 */

// La costura: los 2px de `gap` dejan ver el papel del modal entre filas.
const CARD = "flex flex-col gap-0.5 overflow-hidden rounded-2xl"

// El anillo de foco va hacia adentro: la tarjeta recorta lo que sobresale.
const ROW_FOCUS =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"

/** Filas unidas en una tarjeta de bordes redondos. */
export function SettingsCard({
  as: Tag = "div",
  className,
  children
}: {
  as?: "div" | "ul"
  className?: string
  children: ReactNode
}) {
  return <Tag className={cn(CARD, className)}>{children}</Tag>
}

interface SettingRowProps {
  title: ReactNode
  /** Una línea debajo, cuando el nombre no basta. */
  hint?: ReactNode
  /** Un logo o icono en su cuadro de papel. */
  icon?: ReactNode
  /** Toda la fila activa el control (un switch): se dibuja como `<label>`. */
  asLabel?: boolean
  className?: string
  /** El control: switch, valor, botón o lista. */
  children?: ReactNode
}

/** Un ajuste en una línea. En pantallas angostas el control baja solo. */
export function SettingRow({
  title,
  hint,
  icon,
  asLabel = false,
  className,
  children
}: SettingRowProps) {
  const Tag = asLabel ? "label" : "div"

  return (
    <Tag
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 bg-sidebar px-4 py-3",
        asLabel && "cursor-pointer",
        className
      )}
    >
      <RowText
        title={title}
        hint={hint}
        icon={icon}
      />
      {children && (
        <div className="ml-auto flex max-w-full shrink-0 items-center gap-2">
          {children}
        </div>
      )}
    </Tag>
  )
}

interface SettingDisclosureProps {
  title: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  /** Lo que vale ahora, a la derecha y en gris; se lee sin abrir. */
  summary?: ReactNode
  /** Abierto desde fuera (un acordeón de uno a la vez); si no, se maneja solo. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  defaultOpen?: boolean
  /**
   * Monta el contenido la primera vez que se abre (lo que carga datos). Sin
   * esto queda montado aunque esté cerrado: sus campos se envían igual.
   */
  lazy?: boolean
  children: ReactNode
}

/**
 * Una fila que se abre hacia abajo y guarda un formulario o una lista. Cerrada
 * muestra el valor actual; abierta crece con la curva de la casa.
 */
export function SettingDisclosure({
  title,
  hint,
  icon,
  summary,
  open,
  onOpenChange,
  defaultOpen = false,
  lazy = false,
  children
}: SettingDisclosureProps) {
  const id = useId()
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const isOpen = open ?? ownOpen
  const [opened, setOpened] = useState(isOpen)

  function toggle() {
    const next = !isOpen
    setOwnOpen(next)
    if (next) setOpened(true)
    onOpenChange?.(next)
  }

  return (
    <div className="bg-sidebar">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        aria-controls={id}
        className={cn(
          "flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/70",
          ROW_FOCUS
        )}
      >
        <RowText
          title={title}
          hint={hint}
          icon={icon}
        />
        {/* Abierta, el texto ya se ve en el formulario (un estado sí queda). */}
        {summary !== undefined && !(isOpen && typeof summary === "string") && (
          <span className="max-w-[45%] shrink-0 truncate text-right text-sm text-muted-foreground tabular-nums">
            {summary}
          </span>
        )}
        <ChevronDownIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
            isOpen && "rotate-180 text-foreground"
          )}
        />
      </button>

      <div
        id={id}
        inert={!isOpen}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-3 px-4 pt-1 pb-4">
            {(!lazy || isOpen || opened) && children}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Nombre, pista y (si hay) el cuadro del icono: la izquierda de cada fila. */
function RowText({
  title,
  hint,
  icon
}: {
  title: ReactNode
  hint?: ReactNode
  icon?: ReactNode
}) {
  return (
    <span className="flex min-w-0 flex-1 basis-48 items-center gap-3">
      {icon && (
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground">
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        {hint && (
          <span className="text-xs leading-relaxed text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </span>
  )
}
