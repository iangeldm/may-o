"use client"

import { useState } from "react"
import type { Skill } from "@/features/skills"
import {
  type ConnectStart,
  type Connection,
  ConnectionsPanel,
  type ToolPermission,
  catalogStatuses
} from "@/features/tools"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import type { PluginFilter } from "../libs/filter-plugins"
import type {
  ConnectNotice,
  ExtensionsKind,
  ExtensionsScope,
  PluginSummary
} from "../types"
import { ExtensionsToolbar } from "./extensions-toolbar"
import { DiscoverConnectors } from "./views/discover-connectors"
import { DiscoverExtensions } from "./views/discover-extensions"
import { DiscoverSkills } from "./views/discover-skills"
import { HubSkills } from "./views/hub-skills"
import { MyExtensions } from "./views/my-extensions"
import { MySkills } from "./views/my-skills"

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

interface ExtensionsBrowserProps {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  /** En la página se ven las pestañas del tipo; en Configuración, el tipo es la sección. */
  showKinds: boolean
  initialScope: ExtensionsScope
  plugins: PluginSummary[]
  skills: Skill[]
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
  notice?: ConnectNotice
}

/**
 * El marketplace: la barra (Mías / Descubrir, buscador, filtros y Agregar) y
 * la vista del tipo elegido. Lo usan la página de Extensiones y Configuración.
 */
export function ExtensionsBrowser({
  kind,
  onKindChange,
  showKinds,
  initialScope,
  plugins,
  skills,
  connections,
  permissions,
  connectors,
  notice
}: ExtensionsBrowserProps) {
  const [scope, setScope] = useState(initialScope)
  const [filter, setFilter] = useState(NO_FILTER)
  const [showAll, setShowAll] = useState(false)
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
    onKindChange(next)
    setShowAll(false)
    setConnect(null)
  }

  function changeScope(next: ExtensionsScope) {
    setScope(next)
    setConnect(null)
  }

  function openConnection(value: ConnectStart = { name: "", url: "" }) {
    onKindChange("connectors")
    setScope("mine")
    setConnect({ value, key: Date.now() })
  }

  return (
    <div className="flex flex-col gap-6">
      <ExtensionsToolbar
        kind={kind}
        onKindChange={changeKind}
        showKinds={showKinds}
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
        <>
          <DiscoverSkills
            plugins={plugins}
            filter={filter}
          />
          <HubSkills />
        </>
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
  )
}
