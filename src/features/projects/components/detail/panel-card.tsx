import type { ReactNode } from "react"

/** Una tarjeta del panel del proyecto: título, detalle a la derecha y contenido. */
export function PanelCard({
  title,
  aside,
  children
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl bg-background p-4">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {aside}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  )
}
