import type { ReactNode } from "react"
import { LoaderCircleIcon } from "lucide-react"

export function TabLoading({
  children = "Cargando…"
}: {
  children?: ReactNode
}) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircleIcon className="size-4 animate-spin" />
      {children}
    </p>
  )
}

/** Nada que mostrar. Dentro de una fila abierta va sin fondo (`bare`). */
export function TabEmpty({
  bare = false,
  children
}: {
  bare?: boolean
  children: ReactNode
}) {
  return (
    <p
      className={`text-sm text-muted-foreground ${bare ? "" : "rounded-2xl bg-sidebar p-4"}`}
    >
      {children}
    </p>
  )
}
