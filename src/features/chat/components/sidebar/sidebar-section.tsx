"use client"

import { type ReactNode, useState } from "react"
import { ChevronRightIcon } from "lucide-react"

/**
 * Un grupo del sidebar ("Tus proyectos", "Recientes"): título pequeño que
 * pliega o despliega su lista, con acciones a la derecha que aparecen al
 * pasar el mouse (siempre en móvil).
 */
export function SidebarSection({
  title,
  actions,
  children
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)

  return (
    <section aria-label={title}>
      <div className="group/section flex h-8 items-center justify-between pr-1">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {title}
          <ChevronRightIcon
            className={`size-3 transition-transform duration-200 ease-out ${open ? "rotate-90" : ""}`}
          />
        </button>
        {actions && (
          <div className="flex items-center transition-opacity focus-within:opacity-100 md:opacity-0 md:group-hover/section:opacity-100">
            {actions}
          </div>
        )}
      </div>
      {open && <div className="mt-0.5">{children}</div>}
    </section>
  )
}
