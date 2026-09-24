"use client"

import { useState } from "react"
import Link from "next/link"
import { BadgeCheckIcon, LoaderCircleIcon } from "lucide-react"
import { Orb } from "@/components/orb"
import { SITE } from "@/config/site"
import { installPlugin } from "../../actions/install-plugin"
import type { PluginSummary } from "../../types"
import { contentsLabel } from "../plugin-card"

/**
 * La extensión destacada de Descubrir, con el orbe de May-O: la oficial más
 * instalada que la persona aún no tiene. El orbe escucha al pasar el mouse.
 */
export function FeaturedBanner({ plugin }: { plugin: PluginSummary }) {
  const [hover, setHover] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [error, setError] = useState("")
  const needsKey = plugin.servers.some((server) => server.needsKey)
  const href = `${SITE.routes.extensions}/${plugin.slug}` as const

  async function install() {
    setInstalling(true)
    const result = await installPlugin(plugin.id, {})
    setInstalling(false)
    setError(result.error ?? "")
  }

  return (
    <section
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className="relative flex items-center gap-6 overflow-hidden rounded-[28px] bg-sidebar p-6 md:p-8"
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <BadgeCheckIcon className="size-3.5" />
          Destacada · de {SITE.brand.name}
        </p>
        <h2 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
          {plugin.name}
        </h2>
        <p className="mt-2 max-w-lg leading-relaxed text-muted-foreground">
          {plugin.description}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {contentsLabel(plugin)}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {needsKey ? (
            <Link
              href={href}
              className="flex h-10 items-center rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-85"
            >
              Instalar
            </Link>
          ) : (
            <button
              type="button"
              onClick={install}
              disabled={installing}
              className="flex h-10 items-center gap-2 rounded-lg bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-60"
            >
              {installing && (
                <LoaderCircleIcon className="size-4 animate-spin" />
              )}
              Agregar
            </button>
          )}
          <Link
            href={href}
            className="flex h-10 items-center rounded-lg px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Ver qué trae
          </Link>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
      </div>
      <Orb
        state={hover ? "listening" : "idle"}
        size={148}
        className="hidden shrink-0 sm:block"
      />
    </section>
  )
}
