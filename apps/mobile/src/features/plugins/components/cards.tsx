import { type ReactNode, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router } from "expo-router"
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BookOpenIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartColumnIcon,
  CheckIcon,
  ClockIcon,
  CodeIcon,
  DatabaseIcon,
  DownloadIcon,
  FileTextIcon,
  GlobeIcon,
  GraduationCapIcon,
  LanguagesIcon,
  LockIcon,
  type LucideIcon,
  MailIcon,
  MegaphoneIcon,
  PaletteIcon,
  PenLineIcon,
  PlusIcon,
  ScaleIcon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
  WalletIcon,
  WorkflowIcon,
  WrenchIcon,
  XIcon
} from "lucide-react-native"
import { Orb } from "@/components/orb"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { plural } from "@/libs/format"
import { FONTS, LAYOUT, RADIUS, TYPE, alpha, useTheme } from "@/theme"
import { installPlugin } from "../api/extensions"
import { type IconName, categoryLabel } from "../libs/catalog"
import type { PluginSummary } from "../types"

/*
 * Las tarjetas del marketplace (web: plugin-card, plugin-icon, status-badge,
 * discover/*): papel sobre el estante, todo el cuadro abre su página.
 */

const ICONS: Record<IconName, LucideIcon> = {
  sparkles: SparklesIcon,
  pen: PenLineIcon,
  languages: LanguagesIcon,
  code: CodeIcon,
  search: SearchIcon,
  globe: GlobeIcon,
  book: BookOpenIcon,
  briefcase: BriefcaseIcon,
  "graduation-cap": GraduationCapIcon,
  database: DatabaseIcon,
  calendar: CalendarIcon,
  mail: MailIcon,
  chart: ChartColumnIcon,
  wrench: WrenchIcon,
  megaphone: MegaphoneIcon,
  wallet: WalletIcon,
  palette: PaletteIcon,
  target: TargetIcon,
  workflow: WorkflowIcon,
  scale: ScaleIcon,
  "file-text": FileTextIcon
}

export function PluginIcon({
  name,
  size = "md"
}: {
  name: string
  size?: "md" | "lg"
}) {
  const { colors } = useTheme()
  const box = size === "lg" ? 56 : 40
  return (
    <View
      style={[
        styles.tile,
        {
          width: box,
          height: box,
          borderRadius: size === "lg" ? RADIUS["2xl"] : RADIUS.xl,
          backgroundColor: colors.muted
        }
      ]}
    >
      <Icon
        icon={ICONS[name as IconName] ?? SparklesIcon}
        size={size === "lg" ? 24 : 20}
      />
    </View>
  )
}

/** El cuadro del ícono para skills y conectores (tinta sobre lavado). */
export function IconTile({
  icon,
  letter
}: {
  icon?: LucideIcon
  letter?: string
}) {
  const { colors } = useTheme()
  return (
    <View
      style={[
        styles.tile,
        {
          width: 40,
          height: 40,
          borderRadius: RADIUS.xl,
          backgroundColor: colors.muted
        }
      ]}
    >
      {icon ? (
        <Icon
          icon={icon}
          size={20}
        />
      ) : (
        <Text style={{ fontFamily: FONTS.display, fontSize: 14 }}>
          {letter}
        </Text>
      )}
    </View>
  )
}

/** "/traducir" como chip junto al nombre de una skill. */
export function CommandChip({ command }: { command: string }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.chip, { backgroundColor: colors.muted }]}>
      <Text style={styles.chipText}>/{command}</Text>
    </View>
  )
}

/** Toda la tarjeta lleva a su página; la acción queda encima y funciona sola. */
export function ItemCard({
  href,
  icon,
  title,
  badge,
  description,
  meta,
  status,
  action
}: {
  href?: string
  icon: ReactNode
  title: string
  badge?: ReactNode
  description: string
  meta: string
  status?: ReactNode
  action?: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole={href ? "link" : undefined}
      disabled={!href}
      onPress={href ? () => router.push(href as Href) : undefined}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.background, opacity: pressed ? 0.85 : 1 }
      ]}
    >
      {icon}
      <View style={styles.cardBody}>
        <View style={[styles.cardTitle, action ? { paddingRight: 36 } : null]}>
          <Text
            variant="label"
            numberOfLines={1}
            style={styles.shrink}
          >
            {title}
          </Text>
          {badge}
        </View>
        <Text
          variant="small"
          tone="muted"
          numberOfLines={2}
          style={styles.cardText}
        >
          {description}
        </Text>
        <View style={styles.cardMeta}>
          {status}
          <Text
            variant="xs"
            tone="muted"
            numberOfLines={1}
            style={styles.shrink}
          >
            {meta}
          </Text>
        </View>
      </View>
      {action && <View style={styles.action}>{action}</View>}
    </Pressable>
  )
}

/** La grilla de tarjetas: dos columnas en pantallas anchas, sobre el estante. */
export function CardGrid({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const two = width >= LAYOUT.md + LAYOUT.sidebarWidth
  const items = Array.isArray(children) ? children.flat() : [children]

  return (
    <View
      style={[
        styles.grid,
        { backgroundColor: colors.sidebar, padding: two ? 12 : 8 }
      ]}
    >
      {items.filter(Boolean).map((child, index) => (
        <View
          key={index}
          style={{ width: two ? "50%" : "100%", padding: 4 }}
        >
          {child}
        </View>
      ))}
    </View>
  )
}

export function CardSection({
  title,
  onShowAll,
  children
}: {
  title: string
  onShowAll?: () => void
  children: ReactNode
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="label">{title}</Text>
        {onShowAll && (
          <Pressable
            accessibilityRole="button"
            onPress={onShowAll}
            style={styles.showAll}
          >
            <Text
              variant="small"
              tone="muted"
            >
              Mostrar todo
            </Text>
            <Icon
              icon={ArrowRightIcon}
              size={14}
              color="mutedForeground"
            />
          </Pressable>
        )}
      </View>
      <CardGrid>{children}</CardGrid>
    </View>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.empty, { backgroundColor: colors.sidebar }]}>
      <Text
        variant="small"
        tone="muted"
        style={styles.center}
      >
        {children}
      </Text>
    </View>
  )
}

/** Instalada, oficial, privada, en revisión o rechazada; nada si no aplica. */
export function StatusBadge({ plugin }: { plugin: PluginSummary }) {
  const { colors } = useTheme()
  const icon = (glyph: LucideIcon, color: string) => (
    <Icon
      icon={glyph}
      size={12}
      color={color}
    />
  )
  if (plugin.mine && plugin.status === "draft") {
    return (
      <StatusPill
        tone="neutral"
        icon={icon(LockIcon, colors.mutedForeground)}
      >
        Privada
      </StatusPill>
    )
  }
  if (plugin.mine && plugin.status === "pending") {
    return (
      <StatusPill
        tone="warning"
        icon={icon(ClockIcon, colors.warning)}
      >
        En revisión
      </StatusPill>
    )
  }
  if (plugin.mine && plugin.status === "rejected") {
    return (
      <StatusPill
        tone="danger"
        icon={icon(XIcon, colors.destructive)}
      >
        Rechazada
      </StatusPill>
    )
  }
  if (plugin.installed) {
    return (
      <StatusPill
        tone="success"
        icon={icon(CheckIcon, colors.success)}
      >
        Instalada
      </StatusPill>
    )
  }
  if (plugin.official) {
    return (
      <StatusPill
        tone="neutral"
        icon={icon(BadgeCheckIcon, colors.mutedForeground)}
      >
        Oficial
      </StatusPill>
    )
  }
  return null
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

/** Con `installable`, el "+"; con `preview` no lleva a ninguna página. */
export function PluginCard({
  plugin,
  installable = false,
  preview = false,
  onInstalled
}: {
  plugin: PluginSummary
  installable?: boolean
  preview?: boolean
  onInstalled?: () => void
}) {
  return (
    <ItemCard
      href={preview ? undefined : `${SITE.routes.extensions}/${plugin.slug}`}
      icon={<PluginIcon name={plugin.icon} />}
      title={plugin.name}
      badge={<StatusBadge plugin={plugin} />}
      description={plugin.description}
      meta={`de ${plugin.authorName} · ${categoryLabel(plugin.category)} · ${contentsLabel(plugin)} · ↓ ${plugin.installs}`}
      action={
        installable ? (
          <InstallButton
            plugin={plugin}
            onInstalled={onInstalled}
          />
        ) : undefined
      }
    />
  )
}

/** Instala en un toque; si un servidor pide clave, lleva a su página. */
export function InstallButton({
  plugin,
  onInstalled
}: {
  plugin: PluginSummary
  onInstalled?: () => void
}) {
  const { colors } = useTheme()
  const [installing, setInstalling] = useState(false)
  const [error, setError] = useState("")
  const [installed, setInstalled] = useState(plugin.installed)

  if (installed) {
    return (
      <View
        accessibilityLabel="Instalada"
        style={[styles.round, { backgroundColor: alpha(colors.success, 0.15) }]}
      >
        <Icon
          icon={CheckIcon}
          color="success"
        />
      </View>
    )
  }

  const needsKey = plugin.servers.some((server) => server.needsKey)

  async function install() {
    if (needsKey) {
      return router.push(`${SITE.routes.extensions}/${plugin.slug}` as Href)
    }
    setInstalling(true)
    const result = await installPlugin(plugin.id, {})
    setInstalling(false)
    setError(result.error ?? "")
    if (!result.error) {
      setInstalled(true)
      onInstalled?.()
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={error || `Instalar ${plugin.name}`}
      disabled={installing}
      onPress={install}
      style={({ pressed }) => [
        styles.round,
        {
          backgroundColor: error
            ? alpha(colors.destructive, 0.1)
            : pressed
              ? colors.muted
              : colors.sidebar
        }
      ]}
    >
      {installing ? (
        <ActivityIndicator
          size="small"
          color={colors.foreground}
        />
      ) : (
        <Icon
          icon={PlusIcon}
          color={error ? "destructive" : "foreground"}
        />
      )}
    </Pressable>
  )
}

/** La oficial más instalada que la persona aún no tiene. */
export function FeaturedBanner({
  plugin,
  onInstalled
}: {
  plugin: PluginSummary
  onInstalled?: () => void
}) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const [installing, setInstalling] = useState(false)
  const [error, setError] = useState("")
  const needsKey = plugin.servers.some((server) => server.needsKey)
  const href = `${SITE.routes.extensions}/${plugin.slug}` as Href

  async function install() {
    if (needsKey) return router.push(href)
    setInstalling(true)
    const result = await installPlugin(plugin.id, {})
    setInstalling(false)
    setError(result.error ?? "")
    if (!result.error) onInstalled?.()
  }

  return (
    <View style={[styles.banner, { backgroundColor: colors.sidebar }]}>
      <View style={styles.shrink}>
        <View style={styles.bannerKicker}>
          <Icon
            icon={BadgeCheckIcon}
            size={14}
            color="mutedForeground"
          />
          <Text
            variant="caption"
            tone="muted"
          >
            Destacada · de {SITE.brand.name}
          </Text>
        </View>
        <Text style={[TYPE.display, styles.bannerTitle]}>{plugin.name}</Text>
        <Text
          tone="muted"
          style={styles.bannerText}
        >
          {plugin.description}
        </Text>
        <Text
          variant="xs"
          tone="muted"
        >
          {contentsLabel(plugin)}
        </Text>
        <View style={styles.bannerActions}>
          <Button
            size="lg"
            loading={installing}
            onPress={install}
            style={styles.bannerButton}
          >
            {needsKey ? "Instalar" : "Agregar"}
          </Button>
          <Button
            size="lg"
            variant="ghost"
            onPress={() => router.push(href)}
          >
            Ver qué trae
          </Button>
        </View>
        {error ? (
          <Text
            variant="small"
            tone="destructive"
          >
            {error}
          </Text>
        ) : null}
      </View>
      {width >= 640 && <Orb size={148} />}
    </View>
  )
}

/** Las instalaciones con su ícono, para la línea de detalles. */
export function InstallsLabel({ count }: { count: number }) {
  return (
    <View style={styles.installs}>
      <Icon
        icon={DownloadIcon}
        size={14}
        color="mutedForeground"
      />
      <Text
        variant="small"
        tone="muted"
      >
        {count}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1, minWidth: 0 },
  center: { textAlign: "center" },
  tile: { alignItems: "center", justifyContent: "center" },
  chip: { borderRadius: RADIUS.md, paddingHorizontal: 6, paddingVertical: 2 },
  chipText: { fontFamily: FONTS.mono, fontSize: 12 },
  card: {
    flexDirection: "row",
    gap: 14,
    borderRadius: RADIUS["2xl"],
    padding: 16,
    height: "100%"
  },
  cardBody: { flex: 1, minWidth: 0 },
  cardTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardText: { marginTop: 2 },
  cardMeta: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  action: { position: "absolute", top: 14, right: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", borderRadius: RADIUS.frame },
  section: { gap: 12 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4
  },
  showAll: { flexDirection: "row", alignItems: "center", gap: 6 },
  empty: {
    borderRadius: RADIUS.frame,
    paddingHorizontal: 24,
    paddingVertical: 56
  },
  round: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center"
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    borderRadius: RADIUS.frame,
    padding: 24
  },
  bannerKicker: { flexDirection: "row", alignItems: "center", gap: 6 },
  bannerTitle: { marginTop: 8 },
  bannerText: { marginTop: 8, marginBottom: 4 },
  bannerActions: {
    marginTop: 20,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  bannerButton: { paddingHorizontal: 20 },
  installs: { flexDirection: "row", alignItems: "center", gap: 4 }
})
