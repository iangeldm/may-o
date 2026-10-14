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

export function TabEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-sidebar p-4 text-sm text-muted-foreground">
      {children}
    </p>
  )
}
