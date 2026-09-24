import type { ReactNode } from "react"
import { ArrowRightIcon } from "lucide-react"

/**
 * Un grupo de tarjetas con su título ("De May-O", "Nuevas"…) y, si hay más,
 * "Mostrar todo".
 */
export function CardSection({
  title,
  onShowAll,
  children
}: {
  title: string
  onShowAll?: () => void
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-medium">{title}</h2>
        {onShowAll && (
          <button
            type="button"
            onClick={onShowAll}
            className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            Mostrar todo
            <ArrowRightIcon className="size-3.5" />
          </button>
        )}
      </div>
      <CardGrid>{children}</CardGrid>
    </section>
  )
}

/** La grilla de tarjetas: dos columnas en pantallas anchas, sobre el estante. */
export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-2 rounded-[28px] bg-sidebar p-2 md:grid-cols-2 md:p-3">
      {children}
    </div>
  )
}

/** Cuando no hay nada que mostrar. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[28px] bg-sidebar px-6 py-14 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}
