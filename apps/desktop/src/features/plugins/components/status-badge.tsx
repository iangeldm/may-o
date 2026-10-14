import {
  BadgeCheckIcon,
  CheckIcon,
  ClockIcon,
  LockIcon,
  XIcon
} from "lucide-react"
import { StatusPill } from "@/components/status-pill"
import type { PluginSummary } from "../types"

/**
 * Instalada, oficial, privada, en revisión o rechazada. `null` si no hay nada
 * que decir.
 */
export function StatusBadge({ plugin }: { plugin: PluginSummary }) {
  if (plugin.mine && plugin.status === "draft") {
    return (
      <StatusPill
        tone="neutral"
        icon={<LockIcon className="size-3" />}
      >
        Privada
      </StatusPill>
    )
  }
  if (plugin.mine && plugin.status === "pending") {
    return (
      <StatusPill
        tone="warning"
        icon={<ClockIcon className="size-3" />}
      >
        En revisión
      </StatusPill>
    )
  }
  if (plugin.mine && plugin.status === "rejected") {
    return (
      <StatusPill
        tone="danger"
        icon={<XIcon className="size-3" />}
      >
        Rechazada
      </StatusPill>
    )
  }
  if (plugin.installed) {
    return (
      <StatusPill
        tone="success"
        icon={<CheckIcon className="size-3" />}
      >
        Instalada
      </StatusPill>
    )
  }
  if (plugin.official) {
    return (
      <StatusPill
        tone="neutral"
        icon={<BadgeCheckIcon className="size-3" />}
      >
        Oficial
      </StatusPill>
    )
  }
  return null
}
