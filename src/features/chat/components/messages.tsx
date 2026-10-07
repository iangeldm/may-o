import { type ReactNode, useState } from "react"
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native"
import { type FileUIPart, isToolUIPart } from "ai"
import * as Clipboard from "expo-clipboard"
import { Image } from "expo-image"
import {
  BookIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  FileTextIcon,
  PencilIcon,
  RefreshCwIcon,
  SquareIcon,
  TimerIcon,
  Volume2Icon,
  ZapIcon
} from "lucide-react-native"
import { DialogButton } from "@/components/dialogs"
import { Markdown } from "@/components/markdown"
import { ModelMark } from "@/components/models"
import { Orb } from "@/components/orb"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { ToolCall } from "@/features/tools/components/tool-call"
import type { ReadAloud } from "@/features/voice/types"
import { messageText } from "@/libs/ai/messages"
import type { ModelInfo } from "@/libs/ai/models"
import { formatMs, formatShortDate } from "@/libs/format"
import { RADIUS, alpha, sans, useTheme } from "@/theme"
import {
  isArtifactCall,
  splitArtifacts,
  toolArtifact,
  withoutArtifacts
} from "../libs/artifacts"
import { messageBlocks } from "../libs/message-blocks"
import type { ChatMessage } from "../types"
import { ArtifactCard } from "./artifacts"
import { ThinkingTrail } from "./thinking-trail"

/*
 * Los mensajes de la web (user-message, assistant-message, message-actions):
 * el tuyo a la derecha en el lavado, la respuesta en la página con su firma.
 */

/** La fila bajo un mensaje: sus botones y la fecha corta ("17 sept"). */
function MessageActions({
  createdAt,
  align = "start",
  children
}: {
  createdAt?: string
  align?: "start" | "end"
  children: ReactNode
}) {
  return (
    <View
      style={[
        styles.actions,
        align === "end"
          ? { flexDirection: "row-reverse", marginRight: -8 }
          : { marginLeft: -8 }
      ]}
    >
      {children}
      {createdAt && (
        <Text
          variant="xs"
          tone="muted"
          style={styles.date}
        >
          {formatShortDate(createdAt)}
        </Text>
      )}
    </View>
  )
}

/** Un botón de la fila: ícono con su nombre para lectores de pantalla. */
function ActionButton({
  label,
  onPress,
  disabled = false,
  children
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  children: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionButton,
        pressed && { backgroundColor: colors.muted },
        disabled && { opacity: 0.4 }
      ]}
    >
      {children}
    </Pressable>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await Clipboard.setStringAsync(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <ActionButton
      label={copied ? "Copiado" : "Copiar"}
      onPress={copy}
    >
      <Icon
        icon={copied ? CheckIcon : CopyIcon}
        color="mutedForeground"
      />
    </ActionButton>
  )
}

/** Tu mensaje: adjuntos encima, el texto a la derecha, copiar y editar debajo. */
export function UserMessage({
  message,
  onEdit
}: {
  message: ChatMessage
  /** No viene mientras la IA responde. */
  onEdit?: (text: string) => void
}) {
  const { colors } = useTheme()
  const files = message.parts.filter((part) => part.type === "file")
  const text = messageText(message)
  const [editing, setEditing] = useState(false)

  return (
    <View style={styles.user}>
      {files.length > 0 && (
        <View style={styles.files}>
          {files.map((file, index) =>
            file.mediaType.startsWith("image/") ? (
              <Image
                key={index}
                source={{ uri: file.url }}
                accessibilityLabel={file.filename ?? "Imagen adjunta"}
                style={styles.image}
                contentFit="cover"
              />
            ) : (
              <View
                key={index}
                style={[styles.fileCard, { backgroundColor: colors.sidebar }]}
              >
                <Icon
                  icon={FileTextIcon}
                  size={14}
                />
                <Text
                  variant="small"
                  numberOfLines={1}
                >
                  {file.filename ?? "archivo"}
                </Text>
              </View>
            )
          )}
        </View>
      )}
      {editing && onEdit ? (
        <EditBox
          text={text}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            setEditing(false)
            onEdit(next)
          }}
        />
      ) : (
        text !== "" && (
          <View style={[styles.bubble, { backgroundColor: colors.muted }]}>
            <Text selectable>{text}</Text>
          </View>
        )
      )}
      {text !== "" && !editing && (
        <MessageActions
          createdAt={message.metadata?.createdAt}
          align="end"
        >
          <CopyButton text={text} />
          {onEdit && (
            <ActionButton
              label="Editar"
              onPress={() => setEditing(true)}
            >
              <Icon
                icon={PencilIcon}
                color="mutedForeground"
              />
            </ActionButton>
          )}
        </MessageActions>
      )}
    </View>
  )
}

/** Tu mensaje en edición: Cancelar o Enviar (responde de nuevo desde ahí). */
function EditBox({
  text,
  onCancel,
  onSave
}: {
  text: string
  onCancel: () => void
  onSave: (text: string) => void
}) {
  const { colors } = useTheme()
  const [value, setValue] = useState(text)
  const clean = value.trim()
  const canSave = clean !== "" && clean !== text.trim()

  return (
    <View style={[styles.editBox, { backgroundColor: colors.muted }]}>
      <TextInput
        accessibilityLabel="Editar mensaje"
        value={value}
        onChangeText={setValue}
        multiline
        autoFocus
        style={[styles.editInput, { color: colors.foreground }]}
      />
      <View style={styles.editButtons}>
        <DialogButton onPress={onCancel}>Cancelar</DialogButton>
        <DialogButton
          tone="primary"
          disabled={!canSave}
          onPress={() => onSave(clean)}
        >
          Enviar
        </DialogButton>
      </View>
    </View>
  )
}

interface AssistantMessageProps {
  message: ChatMessage
  model: ModelInfo
  /** Los archivos de la pregunta: abren el hilo ("Leyó 2 archivos"). */
  files: FileUIPart[]
  /** Sin ella no hay "Leer en voz alta". */
  readAloud?: ReadAloud
  isWriting: boolean
  /** Solo en la última respuesta: regenerarla (con otro modelo, de la lista). */
  regenerate?: {
    models: ModelInfo[]
    onRegenerate: (model?: ModelInfo) => void
  }
  onToolApproval?: (approvalId: string, approved: boolean) => void
  /** Qué artefacto está abierto y cómo abrir otro. */
  artifacts: { openId: string | null; onOpen: (id: string) => void }
  /** Si se regeneró: cuál de las respuestas se ve ("‹ 2/3 ›"). */
  versions?: { index: number; total: number; onChange: (index: number) => void }
}

/** Respuesta de la IA: firma, hilo de trabajo, texto, artefactos, fuentes y botones. */
export function AssistantMessage({
  message,
  model,
  files,
  readAloud,
  isWriting,
  regenerate,
  onToolApproval,
  artifacts,
  versions
}: AssistantMessageProps) {
  const text = messageText(message)
  const blocks = messageBlocks(message.parts, files)
  // Sin el código de los artefactos: para buscar fuentes.
  const readable = withoutArtifacts(text)

  const sources = [
    ...new Set([
      ...message.parts.flatMap((part) =>
        part.type === "source-url" ? [part.url] : []
      ),
      ...(readable.match(/https?:\/\/[^\s)\]>"'`]+/g) ?? []).map((url) =>
        url.replace(/[.,;:!?]+$/, "")
      )
    ])
  ]

  return (
    <View style={styles.assistant}>
      <Signature model={model} />

      <View style={styles.blocks}>
        {blocks.map((block, blockIndex) => {
          if (block.kind === "trail") {
            return (
              <ThinkingTrail
                key={`trail-${blockIndex}`}
                steps={block.steps}
                active={isWriting && blockIndex === blocks.length - 1}
              />
            )
          }

          const { part, index } = block
          // Una llamada a `artifact` sin contenido no se dibuja: el modelo la repite.
          if (isArtifactCall(part)) {
            const artifact = toolArtifact(part)
            if (!artifact) return null
            return (
              <ArtifactCard
                key={artifact.id}
                artifact={artifact}
                active={artifact.id === artifacts.openId}
                onOpen={() => artifacts.onOpen(artifact.id)}
              />
            )
          }
          // La tarjeta para permitir (o no) una herramienta.
          if (isToolUIPart(part)) {
            return (
              <ToolCall
                key={part.toolCallId}
                part={part}
                onApproval={onToolApproval}
              />
            )
          }
          if (part.type === "text") {
            return (
              <View
                key={index}
                style={styles.blocks}
              >
                {splitArtifacts(
                  part.text,
                  `${message.id}:${index}`,
                  part.state !== "streaming"
                ).map((segment, n) =>
                  segment.kind === "text" ? (
                    <Markdown
                      key={n}
                      text={segment.text}
                    />
                  ) : (
                    <ArtifactCard
                      key={n}
                      artifact={segment.artifact}
                      active={segment.artifact.id === artifacts.openId}
                      onOpen={() => artifacts.onOpen(segment.artifact.id)}
                    />
                  )
                )}
              </View>
            )
          }
          return null
        })}

        {!isWriting && sources.length > 0 && <Sources urls={sources} />}
      </View>

      {!isWriting && text !== "" && (
        <MessageActions createdAt={message.metadata?.createdAt}>
          {versions && <VersionPager {...versions} />}
          <CopyButton text={text} />
          {readAloud && (
            <ActionButton
              label={
                readAloud.speakingId === message.id
                  ? "Dejar de leer"
                  : "Leer en voz alta"
              }
              onPress={() => readAloud.toggle(message.id, readable)}
            >
              <Icon
                icon={
                  readAloud.speakingId === message.id ? SquareIcon : Volume2Icon
                }
                size={readAloud.speakingId === message.id ? 14 : 16}
                color={
                  readAloud.speakingId === message.id
                    ? "foreground"
                    : "mutedForeground"
                }
              />
            </ActionButton>
          )}
          {regenerate && (
            <RegenerateMenu
              models={regenerate.models}
              current={model}
              onRegenerate={regenerate.onRegenerate}
            />
          )}
          <AnswerStats metadata={message.metadata} />
        </MessageActions>
      )}
    </View>
  )
}

/** "Usó 3 fuentes": plegado; abierto, los enlaces por dominio. */
function Sources({ urls }: { urls: string[] }) {
  const [open, setOpen] = useState(false)

  return (
    <View style={styles.sources}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.trailHead}
      >
        <Text
          variant="caption"
          tone="muted"
        >
          Usó {urls.length} {urls.length === 1 ? "fuente" : "fuentes"}
        </Text>
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon
            icon={ChevronRightIcon}
            size={14}
            color="mutedForeground"
          />
        </View>
      </Pressable>
      {open &&
        urls.map((url) => (
          <Pressable
            key={url}
            accessibilityRole="link"
            onPress={() => Linking.openURL(url).catch(() => {})}
            style={styles.source}
          >
            <Icon
              icon={BookIcon}
              size={14}
              color="mutedForeground"
            />
            <Text
              variant="small"
              numberOfLines={1}
              style={styles.sourceText}
            >
              {url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}
            </Text>
          </Pressable>
        ))}
    </View>
  )
}

/** "‹ 2/3 ›": pasa entre las respuestas a la misma pregunta. */
function VersionPager({
  index,
  total,
  onChange
}: {
  index: number
  total: number
  onChange: (index: number) => void
}) {
  return (
    <View style={styles.pager}>
      <ActionButton
        label="Respuesta anterior"
        disabled={index === 0}
        onPress={() => onChange(index - 1)}
      >
        <Icon
          icon={ChevronLeftIcon}
          color="mutedForeground"
        />
      </ActionButton>
      <Text
        variant="xs"
        tone="muted"
      >
        {index + 1}/{total}
      </Text>
      <ActionButton
        label="Respuesta siguiente"
        disabled={index === total - 1}
        onPress={() => onChange(index + 1)}
      >
        <Icon
          icon={ChevronRightIcon}
          color="mutedForeground"
        />
      </ActionButton>
    </View>
  )
}

/** Regenerar: con el mismo modelo o con otro de la lista. */
function RegenerateMenu({
  models,
  current,
  onRegenerate
}: {
  models: ModelInfo[]
  current: ModelInfo
  onRegenerate: (model?: ModelInfo) => void
}) {
  const others = models.filter((item) => item.id !== current.id).slice(0, 8)
  return (
    <Menu
      width={240}
      entries={[
        {
          label: "Regenerar",
          icon: RefreshCwIcon,
          onSelect: () => onRegenerate()
        },
        ...(others.length > 0
          ? [
              "separator" as const,
              { heading: "Con otro modelo" },
              ...others.map((model) => ({
                label: model.name,
                onSelect: () => onRegenerate(model)
              }))
            ]
          : [])
      ]}
      trigger={({ onPress }) => (
        <ActionButton
          label="Regenerar respuesta"
          onPress={onPress}
        >
          <Icon
            icon={RefreshCwIcon}
            color="mutedForeground"
          />
        </ActionButton>
      )}
    />
  )
}

/** Velocidad y tiempo total junto a los botones (las respuestas viejas, nada). */
function AnswerStats({ metadata }: { metadata: ChatMessage["metadata"] }) {
  if (metadata?.durationMs === undefined) return null
  const { tokensPerSecond, durationMs } = metadata

  return (
    <View style={styles.stats}>
      {tokensPerSecond != null && (
        <View style={styles.stat}>
          <Icon
            icon={ZapIcon}
            size={14}
            color="mutedForeground"
          />
          <Text
            variant="xs"
            tone="muted"
          >
            {Math.round(tokensPerSecond)} tok/s
          </Text>
        </View>
      )}
      <View style={styles.stat}>
        <Icon
          icon={TimerIcon}
          size={14}
          color="mutedForeground"
        />
        <Text
          variant="xs"
          tone="muted"
        >
          {formatMs(durationMs)}
        </Text>
      </View>
    </View>
  )
}

function Signature({ model }: { model: ModelInfo }) {
  return (
    <View style={styles.signature}>
      <ModelMark
        modelId={model.id}
        provider={model.provider}
      />
      <Text style={{ fontFamily: sans(600), fontSize: 14 }}>{model.name}</Text>
      {model.provider !== model.name && (
        <Text
          variant="small"
          tone="muted"
        >
          {model.provider}
        </Text>
      )}
    </View>
  )
}

/** Línea que marca cuando responde otro modelo. */
export function Relay({ model }: { model: ModelInfo }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.relay, { backgroundColor: colors.sidebar }]}>
      <Text
        variant="caption"
        tone="muted"
      >
        Ahora responde {model.name}
      </Text>
    </View>
  )
}

/** Mientras llega la primera palabra. */
export function Thinking({ model }: { model: ModelInfo }) {
  return (
    <View style={styles.assistant}>
      <Signature model={model} />
      <View
        accessibilityRole="progressbar"
        style={styles.thinking}
      >
        <Orb
          state="thinking"
          size={32}
        />
        <Text
          variant="small"
          tone="muted"
        >
          {model.name} está pensando…
        </Text>
      </View>
    </View>
  )
}

/** El aviso del límite de gasto bajo la última respuesta. */
export function Notice({
  tone,
  children,
  action
}: {
  tone: "warning" | "destructive"
  children: string
  action?: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.notice,
        {
          backgroundColor: alpha(colors[tone], tone === "warning" ? 0.12 : 0.1)
        }
      ]}
    >
      <Text
        variant="small"
        tone={tone}
        style={styles.flex}
      >
        {children}
      </Text>
      {action}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: 2 },
  date: { paddingHorizontal: 6 },
  actionButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  user: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    alignItems: "flex-end",
    gap: 8
  },
  files: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8
  },
  image: { width: 160, height: 160, borderRadius: RADIUS["2xl"] },
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  bubble: {
    borderRadius: RADIUS["2xl"],
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  editBox: {
    width: "100%",
    minWidth: 280,
    gap: 8,
    borderRadius: RADIUS["2xl"],
    padding: 12
  },
  editInput: {
    minHeight: 48,
    fontFamily: sans(400),
    fontSize: 16,
    lineHeight: 26,
    paddingHorizontal: 4,
    textAlignVertical: "top"
  },
  editButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  assistant: { gap: 12 },
  blocks: { gap: 16 },
  signature: { flexDirection: "row", alignItems: "center", gap: 8 },
  trailHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  sources: { gap: 6 },
  source: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2
  },
  sourceText: { flex: 1, textDecorationLine: "underline" },
  pager: { flexDirection: "row", alignItems: "center" },
  stats: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 6
  },
  stat: { flexDirection: "row", alignItems: "center", gap: 4 },
  relay: {
    alignSelf: "center",
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 4
  },
  thinking: { flexDirection: "row", alignItems: "center", gap: 8 },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingVertical: 12
  }
})
