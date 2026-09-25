"use client"

import { useState } from "react"
import Link from "next/link"
import { ShieldCheckIcon } from "lucide-react"
import { PageBar } from "@/components/page-bar"
import { SITE } from "@/config/site"
import { AppShell, type ShellData } from "@/features/chat"
import type { Skill } from "@/features/skills"
import {
  type ConnectStart,
  type Connection,
  ConnectionsPanel,
  type ToolPermission,
  catalogStatuses
} from "@/features/tools"
import type { CatalogConnector } from "@/libs/mcp/catalog"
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
import type { PluginSummary } from "../types"

type ConnectNotice = { connected?: string; error?: string }

interface ExtensionsProps {
  shell: ShellData
  plugins: PluginSummary[]
  skills: Skill[]
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
  notice?: ConnectNotice
  /** Extensiones esperando revisión (solo se muestra a admins). */
  pendingCount: number
  initialKind: ExtensionsKind
  initialScope: ExtensionsScope
}

/**
 * Qué abrir en Mías → Conectores. `key` vuelve a montar el panel; se borra al
 * cambiar de vista a mano.
 */
type ConnectRequest = {
  value?: ConnectStart
  notice?: ConnectNotice
  key: number
}

const NO_FILTER: PluginFilter = { query: "", category: null, sort: "popular" }

export function Extensions({
  shell,
  plugins,
  skills,
  connections,
  permissions,
  connectors,
  notice,
  pendingCount,
  initialKind,
  initialScope
}: ExtensionsProps) {
  const [kind, setKind] = useState(initialKind)
  const [scope, setScope] = useState(initialScope)
  const [filter, setFilter] = useState(NO_FILTER)
  const [showAll, setShowAll] = useState(false)
  // Abrir el editor de conexión: el número vuelve a montar el panel.
  const [connect, setConnect] = useState<ConnectRequest | null>(
    notice?.connected || notice?.error ? { notice, key: 0 } : null
  )

  const counts = {
    skills: skills.length,
    connectors: connections.length,
    extensions: plugins.filter((plugin) => plugin.mine || plugin.installed)
      .length
  }
  const listing = showAll || filter.query !== "" || filter.category !== null

  /*
   * Al cambiar de vista a mano, lo que se pidió abrir ("Conectar Canva") ya
   * se usó: si no se borra, el panel lo vuelve a abrir al regresar.
   */
  function changeKind(next: ExtensionsKind) {
    setKind(next)
    setShowAll(false)
    setConnect(null)
  }

  function changeScope(next: ExtensionsScope) {
    setScope(next)
    setConnect(null)
  }

  function openConnection(value: ConnectStart = { name: "", url: "" }) {
    setKind("connectors")
    setScope("mine")
    setConnect({ value, key: Date.now() })
  }

  return (
    <AppShell data={shell}>
      {(frame) => (
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <PageBar onOpenSidebar={frame.openSidebar}>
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
              {shell.profile.isAdmin && (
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
              onScopeChange={changeScope}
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
            {scope === "mine" && kind === "connectors" && (
              <ConnectionsPanel
                key={connect?.key}
                connections={connections}
                permissions={permissions}
                connectors={connectors}
                startWith={connect?.value ?? null}
                notice={connect?.notice}
              />
            )}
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
                connectors={connectors}
                statuses={catalogStatuses(connections)}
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
      )}
    </AppShell>
  )
}
