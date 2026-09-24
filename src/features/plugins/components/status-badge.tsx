import type { ReactNode } from "react"
import {
  BadgeCheckIcon,
  CheckIcon,
  ClockIcon,
  LockIcon,
  XIcon
} from "lucide-react"
import type { PluginSummary } from "../types"

/**
 * La marca de un plugin: oficial, instalado o, para su autor, privado, en
 * revisión o rechazado. `null` si no hay nada que decir.
 */
export function StatusBadge({ plugin }: { plugin: PluginSummary }) {
  if (plugin.mine && plugin.status === "draft") {
    return (
      <Badge className="bg-muted text-foreground">
        <LockIcon className="size-3" />
        Privada
      </Badge>
    )
  }
  if (plugin.mine && plugin.status === "pending") {
    return (
      <Badge className="bg-warning/12 text-warning">
        <ClockIcon className="size-3" />
        En revisión
      </Badge>
    )
  }
  if (plugin.mine && plugin.status === "rejected") {
    return (
      <Badge className="bg-destructive/10 text-destructive">
        <XIcon className="size-3" />
        Rechazada
      </Badge>
    )
  }
  if (plugin.installed) {
    return (
      <Badge className="bg-foreground text-background">
        <CheckIcon className="size-3" />
        Instalada
      </Badge>
    )
  }
  if (plugin.official) {
    return (
      <Badge className="bg-muted text-foreground">
        <BadgeCheckIcon className="size-3" />
        Oficial
      </Badge>
    )
  }
  return null
}

function Badge({
  className,
  children
}: {
  className: string
  children: ReactNode
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${className}`}
    >
      {children}
    </span>
  )
}
