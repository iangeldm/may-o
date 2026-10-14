import { type ReactNode, useState } from "react"
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router } from "expo-router"
import {
  CheckIcon,
  ChevronDownIcon,
  FolderIcon,
  FolderMinusIcon,
  KeyRoundIcon,
  MenuIcon,
  SquarePenIcon
} from "lucide-react-native"
import { Orb } from "@/components/orb"
import { Icon } from "@/components/ui/icon"
import { Menu, type MenuEntry } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { type ChatProject, type Shell } from "@/features/shell"
import { ChatMenu } from "@/features/shell/components/chat-menu"
import { DEFAULT_MODEL, type ModelInfo } from "@/libs/ai/models"
import { LAYOUT, RADIUS, TOUCH, TYPE, alpha, ripple, useTheme } from "@/theme"
import { buildTitle } from "../libs/messages"
import type { ChatMessage } from "../types"
import { ContextMeter } from "./context-meter"

/** La barra de 56px de la conversación: menú (móvil), proyecto / título y ⋯. */
export function ConversationHeader({
  chatId,
  shell,
  project,
  messages,
  maxTokens,
  onNewChat
}: {
  chatId: string
  shell: Shell
  project: ChatProject | null
  messages: ChatMessage[]
  maxTokens: number
  onNewChat: () => void
}) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const docked = width >= LAYOUT.md
  const chat = shell.chats.find((item) => item.id === chatId)
  const title =
    chat?.title ?? (messages.length > 0 ? buildTitle(messages[0]) : "")
  // El proyecto se cambia cuando la conversación ya tiene respuesta (antes no existe).
  const canMove =
    Boolean(chat) && messages.some((item) => item.role === "assistant")

  const iconButton = ({ pressed }: { pressed: boolean }) => [
    styles.iconButton,
    pressed && { backgroundColor: colors.muted }
  ]

  if (!docked) {
    return (
      <CompactHeader
        chatId={chatId}
        shell={shell}
        project={project}
        title={title}
        messages={messages}
        maxTokens={maxTokens}
        onNewChat={onNewChat}
      />
    )
  }

  return (
    <View style={[styles.header, { paddingHorizontal: docked ? 24 : 12 }]}>
      {!docked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir menú"
          onPress={shell.openSidebar}
          style={iconButton}
        >
          <Icon
            icon={MenuIcon}
            size={20}
            color="mutedForeground"
          />
        </Pressable>
      )}

      <View style={styles.titleRow}>
        {canMove ? (
          <ProjectSelect
            project={project}
            projects={shell.projects}
            onChange={(projectId) => shell.chatActions.move(chatId, projectId)}
          />
        ) : (
          project && (
            <View style={styles.project}>
              <Icon
                icon={FolderIcon}
                color="mutedForeground"
              />
              <Text
                variant="small"
                tone="muted"
                numberOfLines={1}
              >
                {project.name}
              </Text>
            </View>
          )
        )}
        {(canMove || project) && (
          <Text style={{ color: alpha(colors.mutedForeground, 0.6) }}>/</Text>
        )}
        <Text
          variant="label"
          numberOfLines={1}
          style={styles.title}
        >
          {title}
        </Text>
        {chat && (
          <ChatMenu
            chat={chat}
            projects={shell.projects}
            actions={shell.chatActions}
            surface="muted"
          />
        )}
      </View>

      {messages.length > 0 && (
        <ContextMeter
          messages={messages}
          maxTokens={maxTokens}
        />
      )}

      {!docked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nueva conversación"
          onPress={onNewChat}
          style={iconButton}
        >
          <Icon
            icon={SquarePenIcon}
            size={20}
            color="mutedForeground"
          />
        </Pressable>
      )}
    </View>
  )
}

/**
 * La barra en el teléfono: menú, el título al centro (tocarlo abre las
 * opciones de la conversación, con "Mover a proyecto") y nueva conversación.
 * Botones de 44/48 a los lados, al alcance del pulgar.
 */
function CompactHeader({
  chatId,
  shell,
  project,
  title,
  messages,
  maxTokens,
  onNewChat
}: {
  chatId: string
  shell: Shell
  project: ChatProject | null
  title: string
  messages: ChatMessage[]
  maxTokens: number
  onNewChat: () => void
}) {
  const { colors } = useTheme()
  const chat = shell.chats.find((item) => item.id === chatId)

  const iconButton = ({ pressed }: { pressed: boolean }) => [
    styles.touchButton,
    pressed && { backgroundColor: colors.muted }
  ]

  const heading = (
    <>
      {project && (
        <Text
          variant="caption"
          tone="muted"
          numberOfLines={1}
        >
          {project.name}
        </Text>
      )}
      <View style={styles.compactTitleLine}>
        <Text
          variant="label"
          numberOfLines={1}
          style={styles.title}
        >
          {title || "Nueva conversación"}
        </Text>
        {chat && (
          <Icon
            icon={ChevronDownIcon}
            size={16}
            color="mutedForeground"
          />
        )}
      </View>
    </>
  )

  return (
    <View style={styles.compactHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir menú"
        onPress={shell.openSidebar}
        android_ripple={ripple(colors.muted, true)}
        style={iconButton}
      >
        <Icon
          icon={MenuIcon}
          size={22}
        />
      </Pressable>

      <View style={styles.compactCenter}>
        {chat ? (
          <ChatMenu
            chat={chat}
            projects={shell.projects}
            actions={shell.chatActions}
            trigger={({ open, onPress }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${project ? `${project.name}, ` : ""}${title}`}
                accessibilityHint="Opciones de la conversación"
                accessibilityState={{ expanded: open }}
                onPress={onPress}
                style={({ pressed }) => [
                  styles.compactTitle,
                  (pressed || open) && { backgroundColor: colors.muted }
                ]}
              >
                {heading}
              </Pressable>
            )}
          />
        ) : (
          <View
            accessible
            accessibilityRole="header"
            style={styles.compactTitle}
          >
            {heading}
          </View>
        )}
      </View>

      {messages.length > 0 && (
        <ContextMeter
          messages={messages}
          maxTokens={maxTokens}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Nueva conversación"
        onPress={onNewChat}
        android_ripple={ripple(colors.muted, true)}
        style={iconButton}
      >
        <Icon
          icon={SquarePenIcon}
          size={22}
        />
      </Pressable>
    </View>
  )
}

/** El proyecto de la conversación: elegir otro la mueve (o la saca). */
function ProjectSelect({
  project,
  projects,
  onChange
}: {
  project: ChatProject | null
  projects: ChatProject[]
  onChange: (projectId: string | null) => Promise<string | undefined>
}) {
  const { colors } = useTheme()
  const [error, setError] = useState("")

  async function choose(projectId: string | null) {
    if (projectId === (project?.id ?? null)) return
    setError((await onChange(projectId)) ?? "")
  }

  const entries: MenuEntry[] = [
    { heading: "Mover a proyecto" },
    ...projects.map((item) => ({
      label: item.name,
      icon: item.id === project?.id ? CheckIcon : FolderIcon,
      onSelect: () => choose(item.id)
    })),
    ...(projects.length === 0
      ? [
          {
            label: "Crear un proyecto",
            icon: FolderIcon,
            onSelect: () => router.navigate(SITE.routes.projects as Href)
          }
        ]
      : []),
    ...(project
      ? [
          "separator" as const,
          {
            label: "Sacar del proyecto",
            icon: FolderMinusIcon,
            onSelect: () => choose(null)
          }
        ]
      : [])
  ]

  return (
    <Menu
      width={240}
      entries={entries}
      trigger={({ open, onPress }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityHint={error || undefined}
          onPress={onPress}
          style={({ pressed }) => [
            styles.project,
            styles.projectButton,
            (pressed || open) && { backgroundColor: colors.muted }
          ]}
        >
          <Icon
            icon={FolderIcon}
            color={error ? "destructive" : "mutedForeground"}
          />
          <Text
            variant="small"
            tone={error ? "destructive" : "muted"}
            numberOfLines={1}
            style={styles.shrink}
          >
            {project?.name ?? "Sin proyecto"}
          </Text>
          <Icon
            icon={ChevronDownIcon}
            size={14}
            color="mutedForeground"
          />
        </Pressable>
      )}
    />
  )
}

const SUGGESTIONS = [
  "Explícame cómo funciona internet en 5 pasos",
  "Ideas para un proyecto de fin de semana con Next.js",
  "Escribe un correo para pedir un día libre",
  "¿Qué diferencia hay entre IA y machine learning?"
]

/**
 * Conversación nueva: orbe, saludo, aviso de clave, cuadro de texto y
 * sugerencias. En el teléfono el cuadro y las sugerencias van abajo (al
 * alcance del pulgar, ver Conversation) y aquí queda solo el saludo.
 */
export function EmptyState({
  model,
  hasProvider,
  onNeedKey,
  onSuggestion,
  listening = false,
  showOrb = true,
  children
}: {
  listening?: boolean
  /** En la llamada ya hay un orbe en el panel. */
  showOrb?: boolean
  model: ModelInfo
  hasProvider: boolean
  onNeedKey: () => void
  onSuggestion: (text: string) => void
  /** El cuadro de texto; sin él (teléfono), tampoco van las sugerencias. */
  children?: ReactNode
}) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const wide = width >= LAYOUT.md
  const compact = !children

  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.empty}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.emptyColumn}>
        {showOrb && (
          <View style={styles.orb}>
            <Orb
              state={listening ? "listening" : "idle"}
              size={compact ? 88 : 112}
            />
          </View>
        )}
        <Text
          accessibilityRole="header"
          style={[wide ? TYPE.displayWide : TYPE.display, styles.center]}
        >
          ¿En qué te ayudo hoy?
        </Text>
        <Text
          tone="muted"
          style={[styles.center, styles.subtitle]}
        >
          {model.id === DEFAULT_MODEL.id ? (
            "OpenRouter elige por ti un modelo gratuito disponible."
          ) : (
            <>
              Hablas con <Text variant="label">{model.name}</Text> de{" "}
              {model.provider}. Cámbialo cuando quieras.
            </>
          )}
        </Text>

        {!hasProvider && (
          <View
            style={[
              styles.keyNotice,
              { backgroundColor: alpha(colors.info, 0.1) }
            ]}
          >
            <Icon
              icon={KeyRoundIcon}
              color="info"
            />
            <Text
              variant="label"
              tone="info"
              style={styles.flex}
            >
              Para empezar conecta un proveedor. OpenRouter tiene modelos
              gratis.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onNeedKey}
              style={({ pressed }) => [
                styles.keyButton,
                {
                  backgroundColor: colors.foreground,
                  opacity: pressed ? 0.85 : 1
                }
              ]}
            >
              <Text
                variant="label"
                tone="inverse"
              >
                Conectar proveedor
              </Text>
            </Pressable>
          </View>
        )}

        {children && (
          <>
            <View style={{ marginTop: hasProvider ? 32 : 12 }}>{children}</View>
            <Suggestions onPick={onSuggestion} />
          </>
        )}
      </View>
    </ScrollView>
  )
}

/**
 * Ideas para empezar. En el teléfono, una fila que se desliza justo sobre el
 * cuadro de texto; en pantallas anchas, debajo y centradas.
 */
export function Suggestions({
  onPick,
  row = false
}: {
  onPick: (text: string) => void
  row?: boolean
}) {
  const { colors } = useTheme()

  const chips = SUGGESTIONS.map((suggestion) => (
    <Pressable
      key={suggestion}
      accessibilityRole="button"
      accessibilityHint="Envía esta pregunta"
      onPress={() => onPick(suggestion)}
      android_ripple={ripple(colors.muted)}
      style={({ pressed }) => [
        styles.chip,
        row && styles.rowChip,
        { backgroundColor: pressed ? colors.muted : colors.sidebar }
      ]}
    >
      <Text
        variant="small"
        tone="muted"
        numberOfLines={row ? 2 : undefined}
      >
        {suggestion}
      </Text>
    </Pressable>
  ))

  if (!row) return <View style={styles.suggestions}>{chips}</View>

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityLabel="Sugerencias"
      style={styles.rowScroll}
      contentContainerStyle={styles.rowSuggestions}
    >
      {chips}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    height: LAYOUT.topBarHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  iconButton: { padding: 8, borderRadius: RADIUS.sm },
  compactHeader: {
    minHeight: TOUCH + 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6
  },
  touchButton: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  compactCenter: { flex: 1, minWidth: 0, alignItems: "center" },
  compactTitle: {
    maxWidth: "100%",
    minHeight: TOUCH,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10
  },
  compactTitleLine: { flexDirection: "row", alignItems: "center", gap: 4 },
  titleRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  project: {
    maxWidth: 176,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  title: { flexShrink: 1 },
  projectButton: { borderRadius: RADIUS.sm },
  shrink: { flexShrink: 1 },
  empty: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingBottom: 64
  },
  emptyColumn: { width: "100%", maxWidth: LAYOUT.emptyWidth },
  orb: { alignItems: "center", marginBottom: 16 },
  center: { textAlign: "center" },
  subtitle: { marginTop: 12 },
  keyNotice: {
    marginTop: 32,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    rowGap: 8,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  keyButton: {
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  suggestions: {
    marginTop: 20,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8
  },
  chip: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    paddingVertical: 6,
    overflow: "hidden"
  },
  rowScroll: { marginHorizontal: -16, marginBottom: 10, flexGrow: 0 },
  rowSuggestions: { gap: 8, paddingHorizontal: 16 },
  // En la fila son tarjetas de dos líneas, como en las apps de chat.
  rowChip: {
    width: 220,
    minHeight: TOUCH + 12,
    justifyContent: "center",
    borderRadius: RADIUS.xl,
    paddingHorizontal: 14,
    paddingVertical: 10
  }
})
