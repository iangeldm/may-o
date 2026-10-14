"use client"

import { useState } from "react"
import Link from "next/link"
import { CheckIcon, LoaderCircleIcon, PlusIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { installPlugin } from "../../actions/install-plugin"
import type { PluginSummary } from "../../types"

const ROUND =
  "grid size-8 place-items-center rounded-full transition-colors disabled:cursor-wait"

/**
 * Instala en un clic; si un servidor pide clave, lleva a la página de la
 * extensión.
 */
export function InstallButton({ plugin }: { plugin: PluginSummary }) {
  const [installing, setInstalling] = useState(false)
  const [error, setError] = useState("")
  // En Configuración la lista no se recarga sola: se recuerda aquí.
  const [installed, setInstalled] = useState(plugin.installed)

  if (installed) {
    return (
      <span
        title="Instalada"
        aria-label="Instalada"
        className={`${ROUND} bg-success/15 text-success`}
      >
        <CheckIcon className="size-4" />
      </span>
    )
  }

  if (plugin.servers.some((server) => server.needsKey)) {
    return (
      <Link
        href={`${SITE.routes.extensions}/${plugin.slug}`}
        title="Instalar (pide una clave)"
        aria-label={`Instalar ${plugin.name}`}
        className={`${ROUND} bg-sidebar text-foreground hover:bg-muted`}
      >
        <PlusIcon className="size-4" />
      </Link>
    )
  }

  async function install() {
    setInstalling(true)
    const result = await installPlugin(plugin.id, {})
    setInstalling(false)
    setError(result.error ?? "")
    if (!result.error) setInstalled(true)
  }

  return (
    <button
      type="button"
      onClick={install}
      disabled={installing}
      title={error || `Instalar ${plugin.name}`}
      aria-label={`Instalar ${plugin.name}`}
      className={`${ROUND} ${error ? "bg-destructive/10 text-destructive" : "bg-sidebar text-foreground hover:bg-muted"}`}
    >
      {installing ? (
        <LoaderCircleIcon className="size-4 animate-spin" />
      ) : (
        <PlusIcon className="size-4" />
      )}
    </button>
  )
}
