import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import {
  BlocksIcon,
  BookOpenIcon,
  ChartColumnIcon,
  DatabaseIcon,
  ListFilterIcon,
  type LucideIcon,
  PlugIcon,
  PuzzleIcon,
  ServerIcon,
  SlidersHorizontalIcon,
  UserIcon
} from "lucide-react-native"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { ExtensionsBrowser } from "@/features/plugins/components/extensions-browser"
import type { ExtensionsKind } from "@/features/plugins/types"
import { RemoteSettings } from "@/features/remote"
import type { ModelInfo } from "@/libs/ai/models"
import { LAYOUT, RADIUS, useCompact, useTheme } from "@/theme"
import type { Profile } from "@/types/profile"
import type { SettingsTab } from "../types"
import { ModelsTab, PersonalizationTab } from "./personalization-models"
import { SettingsScreen } from "./settings-screen"
import { GeneralTab, ProvidersTab } from "./settings-tabs"
import { DataTab, UsageTab } from "./usage-data"

export interface Tab {
  value: SettingsTab
  label: string
  icon: LucideIcon
  description: string
}

// Las mismas secciones y textos de la web.
export const TABS: Tab[] = [
  {
    value: "general",
    label: "General",
    icon: UserIcon,
    description: "Tu perfil, el tema y la sesión."
  },
  {
    value: "personalization",
    label: "Personalización",
    icon: SlidersHorizontalIcon,
    description: "Lo que la IA sabe de ti y cómo quieres que responda."
  },
  {
    value: "providers",
    label: "Proveedores",
    icon: BlocksIcon,
    description: "Conecta tus claves para usar más modelos y voces."
  },
  {
    value: "models",
    label: "Modelos",
    icon: ListFilterIcon,
    description: "Elige qué modelos ves al escoger uno."
  },
  {
    value: "usage",
    label: "Uso",
    icon: ChartColumnIcon,
    description: "Cuánto gastas, tus límites y el uso de cada modelo."
  },
  {
    value: "data",
    label: "Control de datos",
    icon: DatabaseIcon,
    description: "Exporta, importa, archiva o borra tus conversaciones."
  },
  // Solo en la app (la web no tiene instancia remota).
  {
    value: "remote",
    label: "Instancia remota",
    icon: ServerIcon,
    description:
      "Tu propio servidor de May-O: agrégalo, habla con su agente y conecta Telegram."
  }
]

export const MARKETPLACE: Tab[] = [
  {
    value: "skills",
    label: "Habilidades",
    icon: BookOpenIcon,
    description: "Instrucciones que la IA usa cuando las necesita."
  },
  {
    value: "connectors",
    label: "Conectores",
    icon: PlugIcon,
    description: "Servicios que la IA puede consultar y usar por ti."
  },
  {
    value: "extensions",
    label: "Extensiones",
    icon: PuzzleIcon,
    description: "Paquetes de habilidades y conectores listos para agregar."
  }
]

export const GROUPS = [
  { title: "Configuración", tabs: TABS },
  { title: "Personalizar", tabs: MARKETPLACE }
]

export interface SettingsDialogProps {
  tab: SettingsTab | null
  onTabChange: (tab: SettingsTab | null) => void
  profile: Profile
  /** Todos los modelos de tus claves y los que se ven al elegir en el chat. */
  models: ModelInfo[]
  chatModels: ModelInfo[]
  failedProviders: string[]
  /** Tras guardar algo del perfil o una clave. */
  onProfileChange: () => void
  /** Tras importar, desarchivar o borrar conversaciones. */
  onChatsChange: () => void
  /** Ancho de escritorio: el riel va a la izquierda (en el teléfono, arriba). */
  wide: boolean
}

/**
 * Configuración: riel de secciones en el estante y la sección al lado. En el
 * teléfono es una pantalla completa con la lista de secciones
 * (settings-screen.tsx).
 */
export function SettingsDialog(props: SettingsDialogProps) {
  const compact = useCompact()
  if (compact) {
    return props.tab === null ? null : <SettingsScreen {...props} />
  }
  return <SettingsWindow {...props} />
}

function SettingsWindow({
  tab,
  onTabChange,
  wide,
  ...rest
}: SettingsDialogProps) {
  const { colors } = useTheme()
  const current =
    [...TABS, ...MARKETPLACE].find((item) => item.value === tab) ?? TABS[0]

  const rail = (
    <ScrollView
      horizontal={!wide}
      showsHorizontalScrollIndicator={false}
      style={[
        { backgroundColor: colors.sidebar },
        wide ? styles.railWide : styles.railNarrow
      ]}
      contentContainerStyle={
        wide ? styles.railWideContent : styles.railNarrowContent
      }
    >
      {GROUPS.map((group) => (
        <View
          key={group.title}
          style={wide ? styles.groupWide : styles.groupNarrow}
        >
          {wide && (
            <Text
              variant="caption"
              tone="muted"
              style={styles.groupTitle}
            >
              {group.title}
            </Text>
          )}
          {group.tabs.map(({ value, label, icon }) => {
            const active = value === current.value
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onTabChange(value)}
                style={({ pressed }) => [
                  styles.railItem,
                  active
                    ? { backgroundColor: colors.background }
                    : pressed && { backgroundColor: colors.muted }
                ]}
              >
                <Icon
                  icon={icon}
                  color={active ? "foreground" : "mutedForeground"}
                />
                <Text
                  variant={active ? "label" : "small"}
                  tone={active ? "default" : "muted"}
                >
                  {label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      ))}
    </ScrollView>
  )

  return (
    <Dialog
      open={tab !== null}
      onClose={() => onTabChange(null)}
      title="Configuración"
      maxWidth={896}
      tall
      bare
    >
      <View style={[styles.body, wide && styles.bodyWide]}>
        {rail}
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <Text
              variant="dialogTitle"
              style={styles.sectionTitle}
            >
              {current.label}
            </Text>
            <Text
              variant="small"
              tone="muted"
            >
              {current.description}
            </Text>
          </View>
          <SettingsContent
            tab={current.value}
            onTabChange={onTabChange}
            {...rest}
          />
        </ScrollView>
      </View>
    </Dialog>
  )
}

/** Lo de adentro de una sección (igual en la ventana y en el teléfono). */
export function SettingsContent({
  tab,
  onTabChange,
  profile,
  models,
  chatModels,
  failedProviders,
  onProfileChange,
  onChatsChange
}: Omit<SettingsDialogProps, "wide" | "tab"> & { tab: SettingsTab }) {
  return (
    <View style={styles.tab}>
      {tab === "general" ? (
        <GeneralTab
          profile={profile}
          onSaved={onProfileChange}
        />
      ) : tab === "providers" ? (
        <ProvidersTab
          profile={profile}
          failedProviders={failedProviders}
          onSaved={onProfileChange}
        />
      ) : tab === "personalization" ? (
        <PersonalizationTab
          profile={profile}
          models={chatModels}
          onSaved={onProfileChange}
        />
      ) : tab === "models" ? (
        <ModelsTab
          profile={profile}
          models={models}
          onOpenProviders={() => onTabChange("providers")}
          onSaved={onProfileChange}
        />
      ) : tab === "usage" ? (
        <UsageTab models={models} />
      ) : tab === "data" ? (
        <DataTab onChatsChanged={onChatsChange} />
      ) : tab === "remote" ? (
        <RemoteSettings onNavigate={() => onTabChange(null)} />
      ) : (
        <ExtensionsBrowser
          key={tab}
          kind={tab as ExtensionsKind}
          onKindChange={onTabChange}
          showKinds={false}
          initialScope="mine"
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  bodyWide: { flexDirection: "row" },
  railWide: { width: 208, flexGrow: 0 },
  railWideContent: { padding: 12, gap: 16 },
  railNarrow: { flexGrow: 0 },
  railNarrowContent: { padding: 8, gap: 4 },
  groupWide: { gap: 2 },
  groupNarrow: { flexDirection: "row", gap: 4 },
  groupTitle: { paddingHorizontal: 12, paddingBottom: 4 },
  railItem: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  content: { flex: 1 },
  contentInner: { padding: 20, paddingBottom: 32, gap: 24 },
  sectionTitle: { fontSize: 20, lineHeight: 28 },
  tab: { gap: 40, maxWidth: LAYOUT.emptyWidth }
})
