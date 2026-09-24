import { DownloadIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { categoryLabel } from "../libs/catalog"
import type { PluginSummary } from "../types"
import { InstallButton } from "./discover/install-button"
import { ItemCard } from "./discover/item-card"
import { PluginIcon } from "./plugin-icon"
import { StatusBadge } from "./status-badge"

/**
 * Tarjeta de una extensión: ícono, nombre, marca, qué hace, qué trae,
 * autor e instalaciones. Con `installable`, el "+" para instalar en un clic;
 * con `preview` no es enlace (la vista previa del editor).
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
          de{" "}
          {plugin.official ? SITE.brand.name : plugin.authorName || "Anónimo"} ·{" "}
          {categoryLabel(plugin.category)} · {contentsLabel(plugin)} ·{" "}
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
    parts.push(
      plugin.skillCount === 1 ? "1 skill" : `${plugin.skillCount} skills`
    )
  }
  if (plugin.serverCount > 0) {
    parts.push(
      plugin.serverCount === 1
        ? "1 servidor MCP"
        : `${plugin.serverCount} servidores MCP`
    )
  }
  return parts.join(" · ")
}
