import { DownloadIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { plural } from "@/libs/format"
import { categoryLabel } from "../libs/catalog"
import type { PluginSummary } from "../types"
import { InstallButton } from "./discover/install-button"
import { ItemCard } from "./discover/item-card"
import { PluginIcon } from "./plugin-icon"
import { StatusBadge } from "./status-badge"

/**
 * Con `installable`, el "+" para instalar; con `preview` no es enlace (vista
 * previa del editor).
 */
export function PluginCard({
  plugin,
  installable = false,
  preview = false
}: {
  plugin: PluginSummary
  installable?: boolean
  preview?: boolean
}) {
  return (
    <ItemCard
      href={preview ? undefined : `${SITE.routes.extensions}/${plugin.slug}`}
      icon={<PluginIcon name={plugin.icon} />}
      title={plugin.name}
      badge={<StatusBadge plugin={plugin} />}
      description={plugin.description}
      meta={
        <>
          de {plugin.authorName} · {categoryLabel(plugin.category)} ·{" "}
          {contentsLabel(plugin)} ·{" "}
          <DownloadIcon className="inline size-3 align-[-2px]" />{" "}
          {plugin.installs}
        </>
      }
      action={installable ? <InstallButton plugin={plugin} /> : undefined}
    />
  )
}

/** "2 skills · 1 servidor MCP". */
export function contentsLabel(plugin: {
  skillCount: number
  serverCount: number
}): string {
  const parts = []
  if (plugin.skillCount > 0) {
    parts.push(plural(plugin.skillCount, "skill", "skills"))
  }
  if (plugin.serverCount > 0) {
    parts.push(plural(plugin.serverCount, "servidor MCP", "servidores MCP"))
  }
  return parts.join(" · ")
}
