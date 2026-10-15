import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { type Href, router } from "expo-router"
import {
  BookOpenIcon,
  CheckIcon,
  ChevronDownIcon,
  FileCode2Icon,
  KeyRoundIcon,
  LogInIcon,
  PackageIcon,
  PlugIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon
} from "lucide-react-native"
import { StatusPill } from "@/components/status-pill"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import type { Skill } from "@/features/skills/types"
import type { ConnectionStatus } from "@/features/tools/libs/connection-status"
import { CONNECTOR_GROUPS, type CatalogConnector } from "@/libs/mcp/catalog"
import { RADIUS, alpha, sans, useTheme } from "@/theme"
import { CATEGORIES } from "../libs/catalog"
import {
  type PluginFilter,
  discoverSections,
  matches,
  pluginServers,
  pluginSkills,
  searchPlugins
} from "../libs/filter-plugins"
import type { ExtensionsKind, ExtensionsScope, PluginSummary } from "../types"
import {
  CardGrid,
  CardSection,
  CommandChip,
  EmptyNote,
  FeaturedBanner,
  IconTile,
  InstallButton,
  ItemCard,
  PluginCard
} from "./cards"

/*
 * La barra y las vistas del marketplace (web: extensions-toolbar,
 * filters-menu, add-menu y views/*).
 */

const KINDS: { id: ExtensionsKind; label: string }[] = [
  { id: "skills", label: "Skills" },
  { id: "connectors", label: "Conectores" },
  { id: "extensions", label: "Extensiones" }
]

const SEARCH_LABELS: Record<ExtensionsKind, string> = {
  skills: "Buscar skills",
  connectors: "Buscar conectores",
  extensions: "Buscar extensiones"
}

export function ExtensionsToolbar({
  kind,
  onKindChange,
  showKinds,
  scope,
  onScopeChange,
  counts,
  filter,
  onFilterChange,
  onConnect
}: {
  kind: ExtensionsKind
  onKindChange: (kind: ExtensionsKind) => void
  showKinds: boolean
  scope: ExtensionsScope
  onScopeChange: (scope: ExtensionsScope) => void
  counts: Record<ExtensionsKind, number>
  filter: PluginFilter
  onFilterChange: (filter: PluginFilter) => void
  onConnect: () => void
}) {
  const { colors } = useTheme()
  const filtered = filter.category !== null || filter.sort !== "popular"

  return (
    <View style={styles.toolbar}>
      <View style={styles.toolbarRow}>
        {showKinds &&
          KINDS.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: kind === item.id }}
              onPress={() => onKindChange(item.id)}
              style={[
                styles.kind,
                kind === item.id && { backgroundColor: colors.muted }
              ]}
            >
              <Text
                variant="label"
                tone={kind === item.id ? "default" : "muted"}
              >
                {item.label}
              </Text>
              {counts[item.id] > 0 && (
                <Text
                  variant="xs"
                  tone="muted"
                >
                  {counts[item.id]}
                </Text>
              )}
            </Pressable>
          ))}

        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Mostrar"
          style={[styles.scope, { backgroundColor: colors.sidebar }]}
        >
          {(
            [
              ["mine", "Mías"],
              ["discover", "Descubrir"]
            ] as const
          ).map(([id, label]) => (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: scope === id }}
              onPress={() => onScopeChange(id)}
              style={[
                styles.scopeItem,
                scope === id && { backgroundColor: colors.background }
              ]}
            >
              <Text
                variant="label"
                tone={scope === id ? "default" : "muted"}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.toolbarRow}>
        <View style={[styles.search, { backgroundColor: colors.sidebar }]}>
          <Icon
            icon={SearchIcon}
            color="mutedForeground"
          />
          <TextInput
            accessibilityLabel={SEARCH_LABELS[kind]}
            value={filter.query}
            onChangeText={(query) => onFilterChange({ ...filter, query })}
            placeholder={SEARCH_LABELS[kind]}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[styles.searchInput, { color: colors.foreground }]}
          />
        </View>

        <Menu
          width={208}
          entries={[
            { heading: "Ordenar" },
            {
              label: "Más instaladas",
              icon: filter.sort === "popular" ? CheckIcon : undefined,
              onSelect: () => onFilterChange({ ...filter, sort: "popular" })
            },
            {
              label: "Nuevas",
              icon: filter.sort === "new" ? CheckIcon : undefined,
              onSelect: () => onFilterChange({ ...filter, sort: "new" })
            },
            "separator",
            { heading: "Categoría" },
            {
              label: "Todas",
              icon: filter.category === null ? CheckIcon : undefined,
              onSelect: () => onFilterChange({ ...filter, category: null })
            },
            ...CATEGORIES.map((category) => ({
              label: category.label,
              icon: filter.category === category.id ? CheckIcon : undefined,
              onSelect: () =>
                onFilterChange({ ...filter, category: category.id })
            }))
          ]}
          trigger={({ open, onPress }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filtros"
              onPress={onPress}
              style={[
                styles.iconButton,
                open && { backgroundColor: colors.muted }
              ]}
            >
              <Icon
                icon={SlidersHorizontalIcon}
                color={filtered ? "foreground" : "mutedForeground"}
              />
              {filtered && (
                <View
                  style={[styles.dot, { backgroundColor: colors.foreground }]}
                />
              )}
            </Pressable>
          )}
        />

        <Menu
          width={256}
          entries={[
            {
              label: "Crear skill",
              icon: BookOpenIcon,
              onSelect: () =>
                router.push(`${SITE.routes.extensions}/new?kind=skill` as Href)
            },
            {
              label: "Conectar servidor MCP",
              icon: PlugIcon,
              onSelect: onConnect
            },
            {
              label: "Crear extensión",
              icon: PackageIcon,
              onSelect: () =>
                router.push(`${SITE.routes.extensions}/new` as Href)
            },
            "separator",
            {
              label: "Desde código YAML",
              icon: FileCode2Icon,
              onSelect: () =>
                router.push(`${SITE.routes.extensions}/new?mode=code` as Href)
            }
          ]}
          trigger={({ onPress }) => (
            <Pressable
              accessibilityRole="button"
              onPress={onPress}
              style={[styles.add, { backgroundColor: colors.foreground }]}
            >
              <Icon
                icon={PlusIcon}
                color="background"
              />
              <Text
                variant="label"
                tone="inverse"
              >
                Agregar
              </Text>
              <Icon
                icon={ChevronDownIcon}
                size={14}
                color="background"
              />
            </Pressable>
          )}
        />
      </View>
    </View>
  )
}

/** Un "Crear …" al final de la grilla de lo tuyo. */
function CreateTile({ label, href }: { label: string; href: string }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(href as Href)}
      style={({ pressed }) => [
        styles.create,
        {
          backgroundColor: pressed
            ? colors.background
            : alpha(colors.background, 0.5)
        }
      ]}
    >
      <Icon
        icon={PlusIcon}
        color="mutedForeground"
      />
      <Text
        variant="label"
        tone="muted"
      >
        {label}
      </Text>
    </Pressable>
  )
}

export function MySkills({
  skills,
  plugins,
  filter
}: {
  skills: Skill[]
  plugins: PluginSummary[]
  filter: PluginFilter
}) {
  const pluginOf = new Map(plugins.map((plugin) => [plugin.id, plugin]))
  const shown = skills.filter((skill) =>
    matches(
      filter.query,
      `${skill.name} ${skill.command ?? ""} ${skill.description}`
    )
  )

  if (shown.length === 0 && filter.query) {
    return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
  }

  return (
    <CardGrid>
      {shown.map((skill) => {
        const plugin = skill.pluginId ? pluginOf.get(skill.pluginId) : null
        return (
          <ItemCard
            key={skill.id}
            href={
              plugin ? `${SITE.routes.extensions}/${plugin.slug}` : undefined
            }
            icon={<IconTile icon={BookOpenIcon} />}
            title={skill.name}
            badge={skill.command && <CommandChip command={skill.command} />}
            description={skill.description || "Sin descripción"}
            meta={
              plugin
                ? `de ${plugin.name}`
                : skill.hubRef
                  ? `de GitHub · ${skill.hubRef}`
                  : "Skill suelta"
            }
          />
        )
      })}
      <CreateTile
        label="Crear skill"
        href={`${SITE.routes.extensions}/new?kind=skill`}
      />
    </CardGrid>
  )
}

export function MyExtensions({
  plugins,
  filter
}: {
  plugins: PluginSummary[]
  filter: PluginFilter
}) {
  const mine = plugins
    .filter((plugin) => plugin.mine || plugin.installed)
    .filter((plugin) => !filter.category || plugin.category === filter.category)
    .filter((plugin) =>
      matches(filter.query, `${plugin.name} ${plugin.description}`)
    )
    .sort((a, b) => Number(b.mine) - Number(a.mine))

  if (mine.length === 0 && filter.query) {
    return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
  }

  return (
    <CardGrid>
      {mine.map((plugin) => (
        <PluginCard
          key={plugin.id}
          plugin={plugin}
        />
      ))}
      <CreateTile
        label="Crear extensión"
        href={`${SITE.routes.extensions}/new`}
      />
    </CardGrid>
  )
}

export function DiscoverSkills({
  plugins,
  filter,
  onInstalled
}: {
  plugins: PluginSummary[]
  filter: PluginFilter
  onInstalled: () => void
}) {
  const items = pluginSkills(plugins, filter)
  if (items.length === 0) {
    return <EmptyNote>No hay skills que coincidan.</EmptyNote>
  }

  return (
    <CardGrid>
      {items.map(({ plugin, skill }) => (
        <ItemCard
          key={`${plugin.id}-${skill.name}`}
          href={`${SITE.routes.extensions}/${plugin.slug}`}
          icon={<IconTile icon={BookOpenIcon} />}
          title={skill.name}
          badge={skill.command && <CommandChip command={skill.command} />}
          description={skill.description || plugin.description}
          meta={`de ${plugin.name} · ${plugin.authorName}`}
          status={
            plugin.installed && <StatusPill tone="success">Activa</StatusPill>
          }
          action={
            <InstallButton
              plugin={plugin}
              onInstalled={onInstalled}
            />
          }
        />
      ))}
    </CardGrid>
  )
}

export function DiscoverExtensions({
  plugins,
  filter,
  listing,
  onShowAll,
  onInstalled
}: {
  plugins: PluginSummary[]
  filter: PluginFilter
  /** Buscando, filtrando o con "Mostrar todo": una sola lista. */
  listing: boolean
  onShowAll: (sort: PluginFilter["sort"]) => void
  onInstalled: () => void
}) {
  const card = (plugin: PluginSummary) => (
    <PluginCard
      key={plugin.id}
      plugin={plugin}
      installable
      onInstalled={onInstalled}
    />
  )

  if (listing) {
    const results = searchPlugins(plugins, filter)
    if (results.length === 0) {
      return <EmptyNote>Nada coincide con la búsqueda.</EmptyNote>
    }
    return <CardGrid>{results.map(card)}</CardGrid>
  }

  const { featured, official, popular, recent } = discoverSections(plugins)
  if (!featured && official.length + popular.length === 0) {
    return <EmptyNote>Todavía no hay extensiones publicadas.</EmptyNote>
  }

  return (
    <View style={styles.sections}>
      {featured && (
        <FeaturedBanner
          plugin={featured}
          onInstalled={onInstalled}
        />
      )}
      {official.length > 0 && (
        <CardSection title={`De ${SITE.brand.name}`}>
          {official.map(card)}
        </CardSection>
      )}
      {popular.length > 0 && (
        <CardSection
          title="Populares en la comunidad"
          onShowAll={() => onShowAll("popular")}
        >
          {popular.map(card)}
        </CardSection>
      )}
      {recent.length > 0 && (
        <CardSection
          title="Nuevas"
          onShowAll={() => onShowAll("new")}
        >
          {recent.map(card)}
        </CardSection>
      )}
    </View>
  )
}

const AUTH_NOTES = {
  oauth: "Inicias sesión",
  bearer: "Con clave",
  none: "Sin clave"
}

export function DiscoverConnectors({
  plugins,
  connectors,
  statuses,
  filter,
  onConnect,
  onInstalled
}: {
  plugins: PluginSummary[]
  connectors: CatalogConnector[]
  statuses: Record<string, ConnectionStatus>
  filter: PluginFilter
  onConnect: (catalogId: string) => void
  onInstalled: () => void
}) {
  const catalog = connectors.filter((connector) =>
    matches(
      filter.query,
      `${connector.name} ${connector.description} ${connector.group}`
    )
  )
  const fromPlugins = pluginServers(plugins, filter)

  if (catalog.length + fromPlugins.length === 0) {
    return <EmptyNote>No hay conectores que coincidan.</EmptyNote>
  }

  return (
    <View style={styles.sections}>
      {CONNECTOR_GROUPS.map((group) => {
        const items = catalog.filter((connector) => connector.group === group)
        if (items.length === 0) return null
        return (
          <CardSection
            key={group}
            title={group}
          >
            {items.map((connector) => (
              <CatalogCard
                key={connector.id}
                connector={connector}
                status={statuses[connector.id]}
                onConnect={() => onConnect(connector.id)}
              />
            ))}
          </CardSection>
        )
      })}

      {fromPlugins.length > 0 && (
        <CardSection title="En extensiones">
          {fromPlugins.map(({ plugin, server }) => (
            <ItemCard
              key={`${plugin.id}-${server.name}`}
              href={`${SITE.routes.extensions}/${plugin.slug}`}
              icon={<IconTile icon={PlugIcon} />}
              title={server.name}
              badge={
                server.needsKey && (
                  <Icon
                    icon={KeyRoundIcon}
                    size={14}
                    color="mutedForeground"
                  />
                )
              }
              description={plugin.description}
              meta={`de ${plugin.name} · ${server.url}`}
              action={
                <InstallButton
                  plugin={plugin}
                  onInstalled={onInstalled}
                />
              }
            />
          ))}
        </CardSection>
      )}
    </View>
  )
}

/** Un servicio del catálogo con su "+" para conectarlo. */
export function CatalogCard({
  connector,
  status,
  onConnect
}: {
  connector: CatalogConnector
  status?: ConnectionStatus
  onConnect: () => void
}) {
  const { colors } = useTheme()
  const connected = status?.tone === "success"

  return (
    <View style={[styles.catalog, { backgroundColor: colors.background }]}>
      <IconTile letter={connector.name.charAt(0)} />
      <View style={styles.flex}>
        <Text variant="label">{connector.name}</Text>
        <Text
          variant="small"
          tone="muted"
          numberOfLines={2}
        >
          {connector.description}
        </Text>
        <View style={styles.auth}>
          {status ? (
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
          ) : (
            <>
              <Icon
                icon={connector.auth === "bearer" ? KeyRoundIcon : LogInIcon}
                size={12}
                color="mutedForeground"
              />
              <Text
                variant="xs"
                tone="muted"
              >
                {AUTH_NOTES[connector.auth]}
              </Text>
            </>
          )}
        </View>
      </View>
      {connected ? (
        <View
          accessibilityLabel="Conectado"
          style={[
            styles.round,
            { backgroundColor: alpha(colors.success, 0.15) }
          ]}
        >
          <Icon
            icon={CheckIcon}
            color="success"
          />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Conectar ${connector.name}`}
          onPress={onConnect}
          style={({ pressed }) => [
            styles.round,
            { backgroundColor: pressed ? colors.muted : colors.sidebar }
          ]}
        >
          <Icon icon={PlusIcon} />
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  toolbar: { gap: 8 },
  toolbarRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  kind: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  scope: { flexDirection: "row", gap: 4, borderRadius: RADIUS.lg, padding: 4 },
  scopeItem: {
    height: 28,
    justifyContent: "center",
    borderRadius: RADIUS.md,
    paddingHorizontal: 12
  },
  search: {
    flex: 1,
    minWidth: 180,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  searchInput: { flex: 1, height: "100%", fontFamily: sans(400), fontSize: 14 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  dot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3
  },
  add: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.lg,
    paddingLeft: 12,
    paddingRight: 10
  },
  create: {
    minHeight: 112,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADIUS["2xl"],
    padding: 16
  },
  sections: { gap: 40 },
  catalog: {
    flexDirection: "row",
    gap: 14,
    borderRadius: RADIUS["2xl"],
    padding: 16,
    height: "100%"
  },
  auth: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 4 },
  round: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center"
  }
})
