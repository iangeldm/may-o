"use client"

import { useState } from "react"
import { DownloadIcon } from "lucide-react"
import { uninstallPlugin } from "../actions/uninstall-plugin"
import { categoryLabel } from "../libs/catalog"
import type { PluginDetail } from "../types"
import { InstallDialog } from "./install-dialog"
import { PluginIcon } from "./plugin-icon"
import { StatusBadge } from "./status-badge"

/**
 * Cabecera de la página de un plugin: ícono, nombre, autor, versión,
 * instalaciones y los botones para instalar, actualizar o desinstalar.
 */
export function PluginHeader({ plugin }: { plugin: PluginDetail }) {
  const [installing, setInstalling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const outdated =
    plugin.installed && plugin.installedVersion !== plugin.version
  const canInstall = plugin.status === "published" || plugin.mine

  async function uninstall() {
    setBusy(true)
    const result = await uninstallPlugin(plugin.id)
    setBusy(false)
    setError(result.error ?? "")
  }

  return (
    <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
      <PluginIcon
        name={plugin.icon}
        size="lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            {plugin.name}
          </h1>
          <StatusBadge plugin={plugin} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {plugin.authorName || "Anónimo"} · {categoryLabel(plugin.category)} ·
          v{plugin.version} ·{" "}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <DownloadIcon className="size-3.5" />
            {plugin.installs}
          </span>
        </p>
        <p className="mt-3 max-w-2xl leading-relaxed">{plugin.description}</p>
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        {plugin.installed && (
          <button
            type="button"
            onClick={uninstall}
            disabled={busy}
            className="h-10 rounded-lg bg-sidebar px-4 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
          >
            {plugin.mine ? "Desactivar" : "Desinstalar"}
          </button>
        )}
        {canInstall && (!plugin.installed || outdated) && (
          <button
            type="button"
            onClick={() => setInstalling(true)}
            className="h-10 rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-85"
          >
            {installLabel(plugin, outdated)}
          </button>
        )}
      </div>

      <InstallDialog
        plugin={plugin}
        open={installing}
        onOpenChange={setInstalling}
      />
    </header>
  )
}

function installLabel(plugin: PluginDetail, outdated: boolean): string {
  if (outdated) return `Actualizar a v${plugin.version}`
  return plugin.mine ? "Activar" : "Instalar"
}
