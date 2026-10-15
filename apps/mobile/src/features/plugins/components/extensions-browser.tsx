import { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, StyleSheet, View } from "react-native"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import type { Skill } from "@/features/skills/types"
import {
  type ConnectStart,
  ConnectionsPanel
} from "@/features/tools/components/connections"
import { catalogStatuses } from "@/features/tools/libs/connection-status"
import type { Connection, ToolPermission } from "@/features/tools/types"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import { useTheme } from "@/theme"
import { loadMarketplace } from "../api/extensions"
import type { PluginFilter } from "../libs/filter-plugins"
import type { ExtensionsKind, ExtensionsScope, PluginSummary } from "../types"
import { HubSkills } from "./hub-skills"
import {
  DiscoverConnectors,
  DiscoverExtensions,
  DiscoverSkills,
  ExtensionsToolbar,
  MyExtensions,
  MySkills
} from "./views"

const NO_FILTER: PluginFilter = { query: "", category: null, sort: "popular" }

interface Marketplace {
  plugins: PluginSummary[]
  skills: Skill[]
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
}

/** Carga el marketplace y lo recarga cuando algo cambia (instalar, conectar). */
function useMarketplace() {
  const [data, setData] = useState<Marketplace | null>(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadMarketplace()
      .then((next) => {
        if (!cancelled) {
          setData(next)
          setFailed(false)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  return { data, failed, reload }
}

/**
 * El marketplace (web: extensions-browser.tsx): la barra y la vista del tipo
 * elegido. Lo usan /extensions y Configuración.
 */
export function ExtensionsBrowser({
  kind,
  onKindChange,
  showKinds,
  initialScope
}: {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  showKinds: boolean
  initialScope: ExtensionsScope
}) {
  const { colors } = useTheme()
  const { data, failed, reload } = useMarketplace()
  const [scope, setScope] = useState(initialScope)
  const [filter, setFilter] = useState(NO_FILTER)
  const [showAll, setShowAll] = useState(false)
  const [connect, setConnect] = useState<{
    value: ConnectStart
    key: number
  } | null>(null)

  if (failed) {
    return (
      <View style={styles.state}>
        <Text
          variant="small"
          tone="muted"
        >
          No pudimos cargar esta sección.
        </Text>
        <Button
          variant="secondary"
          onPress={reload}
        >
          Reintentar
        </Button>
      </View>
    )
  }
  if (!data) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.mutedForeground} />
      </View>
    )
  }

  const { plugins, skills, connections, permissions, connectors } = data
  const counts = {
    skills: skills.length,
    connectors: connections.length,
    extensions: plugins.filter((plugin) => plugin.mine || plugin.installed)
      .length
  }
  const listing = showAll || filter.query !== "" || filter.category !== null

  function changeKind(next: ExtensionsKind) {
    onKindChange(next)
    setShowAll(false)
    setConnect(null)
  }

  function openConnection(value: ConnectStart) {
    onKindChange("connectors")
    setScope("mine")
    setConnect({ value, key: Date.now() })
  }

  return (
    <View style={styles.browser}>
      <ExtensionsToolbar
        kind={kind}
        onKindChange={changeKind}
        showKinds={showKinds}
        scope={scope}
        onScopeChange={(next) => {
          setScope(next)
          setConnect(null)
        }}
        counts={counts}
        filter={filter}
        onFilterChange={setFilter}
        onConnect={() => openConnection({ blank: true })}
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
          key={`${connect?.key ?? 0}-${connections.length}`}
          connections={connections}
          permissions={permissions}
          connectors={connectors}
          startWith={connect?.value ?? null}
          onChanged={reload}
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
            onInstalled={reload}
          />
          <HubSkills onChanged={reload} />
        </>
      )}
      {scope === "discover" && kind === "connectors" && (
        <DiscoverConnectors
          plugins={plugins}
          connectors={connectors}
          statuses={catalogStatuses(connections)}
          filter={filter}
          onConnect={(catalogId) => openConnection({ catalogId })}
          onInstalled={reload}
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
          onInstalled={reload}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  browser: { gap: 24 },
  state: { alignItems: "center", gap: 12, paddingVertical: 48 }
})
