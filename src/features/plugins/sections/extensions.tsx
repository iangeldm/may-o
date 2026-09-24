"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import Link from "next/link"
import { ShieldCheckIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import type { Profile } from "@/types/profile"
import {
  type ExtensionsKind,
  type ExtensionsScope,
  ExtensionsToolbar
} from "../components/extensions-toolbar"
import { DiscoverConnectors } from "../components/views/discover-connectors"
import { DiscoverExtensions } from "../components/views/discover-extensions"
import { DiscoverSkills } from "../components/views/discover-skills"
import { MyExtensions } from "../components/views/my-extensions"
import { MySkills } from "../components/views/my-skills"
import type { PluginFilter } from "../libs/filter-plugins"
import type { PluginSummary, SkillItem } from "../types"

interface ExtensionsProps {
  profile: Profile
  /** Abre el sidebar (en el celular); lo da el marco. */
  onOpenSidebar: () => void
  plugins: PluginSummary[]
  skills: SkillItem[]
  /** Cuántas conexiones MCP tiene (el contador de Conectores). */
  connectionCount: number
  /**
   * Mías → Conectores: el panel de conexiones (lo da la feature tools).
   * `start` abre su editor con ese servidor; `key` lo vuelve a montar.
   */
  renderConnections: (
    start: { server: { name: string; url: string }; key: number } | null
  ) => ReactNode
  /** Extensiones esperando revisión (solo se muestra a admins). */
  pendingCount: number
  initialKind: ExtensionsKind
  initialScope: ExtensionsScope
}

const NO_FILTER: PluginFilter = { query: "", category: null, sort: "popular" }

/**
 * /extensions: todo lo que suma habilidades a May-O. Arriba el tipo
 * (Skills · Conectores · Extensiones) y si ver lo tuyo o descubrir; debajo,
 * la vista que toca.
 */
export function Extensions({
  profile,
  onOpenSidebar,
  plugins,
  skills,
  connectionCount,
  renderConnections,
  pendingCount,
  initialKind,
  initialScope
}: ExtensionsProps) {
  const [kind, setKind] = useState(initialKind)
  const [scope, setScope] = useState(initialScope)
  const [filter, setFilter] = useState(NO_FILTER)
  const [showAll, setShowAll] = useState(false)
  // Abrir el editor de conexión: el número vuelve a montar el panel.
  const [connect, setConnect] = useState<{
    server: { name: string; url: string }
    key: number
  } | null>(null)

  const counts = {
    skills: skills.length,
    connectors: connectionCount,
    extensions: plugins.filter((plugin) => plugin.mine || plugin.installed)
      .length
  }
  const listing = showAll || filter.query !== "" || filter.category !== null

  function changeKind(next: ExtensionsKind) {
    setKind(next)
    setShowAll(false)
  }

  function openConnection(server = { name: "", url: "" }) {
    setKind("connectors")
    setScope("mine")
    setConnect({ server, key: Date.now() })
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
      <PageBar onOpenSidebar={onOpenSidebar}>
        <p className="truncate font-medium">Extensiones</p>
      </PageBar>

      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-4 pb-16 md:px-6 md:pt-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              Extensiones
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Enséñale a May-O a trabajar a tu manera y conéctalo con tus
              herramientas.
            </p>
          </div>
          {profile.isAdmin && (
            <Link
              href={`${SITE.routes.extensions}/review`}
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ShieldCheckIcon className="size-4" />
              Revisar
              {pendingCount > 0 && (
                <span className="rounded-full bg-foreground px-1.5 text-xs text-background tabular-nums">
                  {pendingCount}
                </span>
              )}
            </Link>
          )}
        </header>

        <ExtensionsToolbar
          kind={kind}
          onKindChange={changeKind}
          scope={scope}
          onScopeChange={setScope}
          counts={counts}
          filter={filter}
          onFilterChange={setFilter}
          onConnect={() => openConnection()}
        />

        {scope === "mine" && kind === "skills" && (
          <MySkills
            skills={skills}
            plugins={plugins}
            filter={filter}
          />
        )}
        {scope === "mine" &&
          kind === "connectors" &&
          renderConnections(connect)}
        {scope === "mine" && kind === "extensions" && (
          <MyExtensions
            plugins={plugins}
            filter={filter}
          />
        )}
        {scope === "discover" && kind === "skills" && (
          <DiscoverSkills
            plugins={plugins}
            filter={filter}
          />
        )}
        {scope === "discover" && kind === "connectors" && (
          <DiscoverConnectors
            plugins={plugins}
            filter={filter}
            onConnect={openConnection}
          />
        )}
        {scope === "discover" && kind === "extensions" && (
          <DiscoverExtensions
            plugins={plugins}
            filter={filter}
            listing={listing}
            onShowAll={(sort) => {
              setFilter({ ...filter, sort })
              setShowAll(true)
            }}
          />
        )}
      </div>
    </main>
  )
}
