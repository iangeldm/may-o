import { useRef, useState } from "react"
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native"
import type { ChatStatus } from "ai"
import { ArrowDownIcon } from "lucide-react-native"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import type { ReadAloud } from "@/features/voice/types"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { FLOAT_SHADOW, LAYOUT, RADIUS, useTheme } from "@/theme"
import { hasContent, showVersion } from "../libs/messages"
import type { ChatMessage } from "../types"
import {
  AssistantMessage,
  Notice,
  Relay,
  Thinking,
  UserMessage
} from "./messages"

interface MessageListProps {
  messages: ChatMessage[]
  /** Todos los modelos: firman cada respuesta, aunque estén ocultos. */
  models: ModelInfo[]
  /** Los que se ofrecen al regenerar con otro modelo (sin los ocultos). */
  pickableModels: ModelInfo[]
  /** El modelo elegido: firma la respuesta mientras no llega la suya. */
  modelId: string
  status: ChatStatus
  error?: Error
  onRegenerate: (model?: ModelInfo) => void
  onEdit: (messageId: string, text: string) => void
  onToolApproval: (approvalId: string, approved: boolean) => void
  openArtifactId: string | null
  onOpenArtifact: (id: string) => void
  readAloud?: ReadAloud
}

// A cuántos px del final todavía cuenta como "abajo".
const NEAR_BOTTOM = 48

/**
 * Port de message-list.tsx: columna de 768px, 32px entre mensajes. Se pega al
 * final mientras llega la respuesta, salvo que subas a leer.
 */
export function MessageList({
  messages,
  models,
  pickableModels,
  modelId,
  status,
  error,
  onRegenerate,
  onEdit,
  onToolApproval,
  openArtifactId,
  onOpenArtifact,
  readAloud
}: MessageListProps) {
  const { colors } = useTheme()
  const scroll = useRef<ScrollView>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [shownVersions, setShownVersions] = useState<Record<string, number>>({})

  const isBusy = status === "submitted" || status === "streaming"
  const lastMessage = messages.at(-1)
  const waitingForContent =
    isBusy &&
    (lastMessage?.role === "user" ||
      (lastMessage?.role === "assistant" && !hasContent(lastMessage)))

  const modelOf = (message?: ChatMessage) =>
    findModel(models, message?.metadata?.model ?? modelId)

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent
    const distance =
      contentSize.height - layoutMeasurement.height - contentOffset.y
    setAtBottom(distance < NEAR_BOTTOM)
  }

  return (
    <View style={styles.flex}>
      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.content}
        onScroll={onScroll}
        scrollEventThrottle={64}
        onContentSizeChange={() => {
          if (atBottom) scroll.current?.scrollToEnd({ animated: false })
        }}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((message, index) => {
          if (message.role === "user") {
            return (
              <UserMessage
                key={message.id}
                message={message}
                onEdit={isBusy ? undefined : (text) => onEdit(message.id, text)}
              />
            )
          }

          const isLast = index === messages.length - 1
          if (isLast && waitingForContent) return null

          const versions = message.metadata?.versions ?? []
          const shown = shownVersions[message.id] ?? versions.length
          const view = showVersion(message, shown)
          const model = modelOf(view)
          const previous = messages
            .slice(0, index)
            .findLast((item) => item.role === "assistant")
          const isRelay =
            previous !== undefined && modelOf(previous).id !== model.id
          const question = messages[index - 1]
          const files =
            question?.role === "user"
              ? question.parts.filter((part) => part.type === "file")
              : []

          return (
            <View
              key={message.id}
              style={styles.group}
            >
              {isRelay && <Relay model={model} />}
              <AssistantMessage
                message={view}
                model={model}
                files={files}
                readAloud={readAloud}
                isWriting={isLast && status === "streaming"}
                artifacts={{ openId: openArtifactId, onOpen: onOpenArtifact }}
                regenerate={
                  isLast && !isBusy
                    ? { models: pickableModels, onRegenerate }
                    : undefined
                }
                onToolApproval={view === message ? onToolApproval : undefined}
                versions={
                  versions.length > 0
                    ? {
                        index: shown,
                        total: versions.length + 1,
                        onChange: (next) =>
                          setShownVersions({
                            ...shownVersions,
                            [message.id]: next
                          })
                      }
                    : undefined
                }
              />
              {isLast && message.metadata?.spendWarning && (
                <Notice tone="warning">{message.metadata.spendWarning}</Notice>
              )}
            </View>
          )
        })}

        {waitingForContent && (
          <Thinking
            model={modelOf(
              lastMessage?.role === "assistant" ? lastMessage : undefined
            )}
          />
        )}

        {error && (
          <Notice
            tone="destructive"
            action={
              <Pressable
                accessibilityRole="button"
                onPress={() => onRegenerate()}
                style={styles.retry}
              >
                <Text variant="label">Reintentar</Text>
              </Pressable>
            }
          >
            {error.message}
          </Notice>
        )}
      </ScrollView>

      {!atBottom && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ir al final"
          onPress={() => scroll.current?.scrollToEnd({ animated: true })}
          style={[
            styles.toBottom,
            FLOAT_SHADOW,
            { backgroundColor: colors.background }
          ]}
        >
          <Icon icon={ArrowDownIcon} />
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: LAYOUT.chatWidth,
    alignSelf: "center",
    gap: 32,
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40
  },
  group: { gap: 32 },
  retry: { marginVertical: -4, paddingHorizontal: 10, paddingVertical: 4 },
  toBottom: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    borderRadius: RADIUS.full,
    padding: 8
  }
})
