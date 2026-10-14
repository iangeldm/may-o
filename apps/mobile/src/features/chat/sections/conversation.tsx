import { useEffect, useMemo, useRef, useState } from "react"
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Text } from "@/components/ui/text"
import type { ChatProject } from "@/features/shell"
import { useShell } from "@/features/shell"
import { ReadAloudBar, VoiceCall } from "@/features/voice/components/voice"
import { useReadAloud } from "@/features/voice/hooks/use-voice"
import type { Effort } from "@/libs/ai/efforts"
import { messageText } from "@/libs/ai/messages"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { haptic } from "@/libs/haptics"
import { KEYBOARD_BEHAVIOR, LAYOUT, useCompact, useKeyboardOpen } from "@/theme"
import { setPermissionMode } from "../api/chat-settings"
import { streamTitle } from "../api/title"
import { ArtifactPanel } from "../components/artifacts"
import { ChatForm } from "../components/chat-form"
import {
  ConversationHeader,
  EmptyState,
  Suggestions
} from "../components/header-and-empty"
import { MessageList } from "../components/message-list"
import { useConversation } from "../hooks/use-conversation"
import { chatArtifacts, withoutArtifacts } from "../libs/artifacts"
import { type PendingStart, clearPendingStart } from "../libs/pending-start"
import type { ChatMessage, PermissionMode } from "../types"

interface ConversationProps {
  chatId: string
  project: ChatProject | null
  initialMessages: ChatMessage[]
  /** El primer mensaje, si se empezó fuera del chat (se envía al abrir). */
  initialStart?: PendingStart | null
  modelId: string
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
  onNewChat: () => void
  /** El modo de permisos guardado de la conversación (una nueva: "manual"). */
  initialPermissionMode: PermissionMode
}

/** Port de may-o/src/features/chat/sections/conversation.tsx. */
export function Conversation({
  chatId,
  project,
  initialMessages,
  initialStart = null,
  modelId,
  onModelChange,
  effort,
  onEffortChange,
  onNewChat,
  initialPermissionMode
}: ConversationProps) {
  const shell = useShell()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const { models, chatModels, failedProviders } = shell
  const onNeedKey = () => shell.openSettings("providers")
  const hasProvider = shell.profile.providers.length > 0
  const [permissionMode, setMode] = useState(initialPermissionMode)
  const [listening, setListening] = useState(false)
  const [inCall, setInCall] = useState(false)
  const readAloud = useReadAloud()
  const compact = useCompact()
  const keyboardOpen = useKeyboardOpen()

  // Si el modelo elegido quedó oculto en Configuración → Modelos, el automático.
  const model = chatModels.find((item) => item.id === modelId) ?? DEFAULT_MODEL
  const {
    messages,
    status,
    error,
    queue,
    send,
    sendFromCall,
    stop,
    edit,
    regenerate,
    answerApproval
  } = useConversation({
    chatId,
    initialMessages,
    model,
    effort,
    projectId: project?.id,
    permissionMode,
    hasProvider,
    onNeedKey,
    onFinished: (id, title) => shell.moveToTop(id, title, project),
    // El nombre llega en streaming; si falla, el inicio del primer mensaje.
    onFirstAnswer: async (fallbackTitle) => {
      const show = (title: string) => shell.showChatTitle(chatId, title)
      const title = await streamTitle(chatId, model.id, show)
      if (!title) show(fallbackTitle)
    }
  })

  useInitialPrompt(initialStart, !shell.modelsLoading, send)
  const lastAnswer = messages.findLast((item) => item.role === "assistant")
  const artifacts = useArtifactPanel(messages, status === "streaming")
  useAnnouncements(status, error)

  // Se ve al instante; si la conversación ya existe, queda guardado en ella.
  async function changePermissionMode(mode: PermissionMode) {
    const previous = permissionMode
    setMode(mode)
    const result = await setPermissionMode(chatId, mode)
    if (result.error) setMode(previous)
  }

  const composer = inCall ? (
    <VoiceCall
      busy={status === "submitted" || status === "streaming"}
      answer={
        lastAnswer && {
          id: lastAnswer.id,
          text: withoutArtifacts(messageText(lastAnswer))
        }
      }
      error={error?.message}
      onSend={sendFromCall}
      onStop={stop}
      onEnd={() => setInCall(false)}
    />
  ) : (
    <ChatForm
      status={status}
      choice={{
        models: chatModels,
        failedProviders,
        model,
        onModelChange,
        effort,
        onEffortChange
      }}
      queue={queue}
      needsKey={!hasProvider}
      onNeedKey={onNeedKey}
      onSend={send}
      onStop={stop}
      onOpenSettings={shell.openSettings}
      permission={{ mode: permissionMode, onChange: changePermissionMode }}
      onListeningChange={(isListening) => {
        setListening(isListening)
        if (isListening) readAloud.stop()
      }}
      onStartCall={() => {
        readAloud.stop()
        setInCall(true)
      }}
    />
  )

  // Desde 1024px el artefacto va a la derecha del chat (la mitad).
  const docked = width >= LAYOUT.lg
  // Con el teclado abierto no hace falta el borde del sistema debajo.
  const bottomInset = keyboardOpen ? 8 : (compact ? 8 : 16) + insets.bottom

  return (
    <View style={styles.row}>
      <KeyboardAvoidingView
        behavior={KEYBOARD_BEHAVIOR}
        style={[styles.main, { paddingTop: insets.top }]}
      >
        <ConversationHeader
          chatId={chatId}
          shell={shell}
          project={project}
          messages={messages}
          maxTokens={model.contextLength}
          onNewChat={onNewChat}
        />

        {messages.length === 0 && compact ? (
          // Teléfono: el saludo al centro; sugerencias y cuadro abajo.
          <>
            <EmptyState
              model={model}
              hasProvider={hasProvider}
              onNeedKey={onNeedKey}
              onSuggestion={send}
              listening={listening}
              showOrb={!inCall}
            />
            <View style={[styles.bottom, { paddingBottom: bottomInset }]}>
              {!inCall && hasProvider && (
                <Suggestions
                  row
                  onPick={send}
                />
              )}
              {composer}
            </View>
          </>
        ) : messages.length === 0 ? (
          <EmptyState
            model={model}
            hasProvider={hasProvider}
            onNeedKey={onNeedKey}
            onSuggestion={send}
            listening={listening}
            showOrb={!inCall}
          >
            {composer}
          </EmptyState>
        ) : (
          <>
            <MessageList
              messages={messages}
              models={models}
              pickableModels={chatModels}
              modelId={modelId}
              status={status}
              error={error}
              onRegenerate={regenerate}
              onEdit={edit}
              onToolApproval={answerApproval}
              openArtifactId={artifacts.openId}
              onOpenArtifact={artifacts.show}
              readAloud={readAloud}
            />
            <View style={[styles.bottom, { paddingBottom: bottomInset }]}>
              {!inCall && <ReadAloudBar readAloud={readAloud} />}
              {composer}
              {/* Mientras escribes en el teléfono, el espacio es para leer. */}
              {!(compact && keyboardOpen) && (
                <Text
                  variant="xs"
                  tone="muted"
                  style={styles.disclaimer}
                >
                  Los modelos gratuitos pueden equivocarse. Verifica la
                  información importante.
                </Text>
              )}
            </View>
          </>
        )}
      </KeyboardAvoidingView>

      {artifacts.open && (
        <View style={docked ? styles.side : undefined}>
          <ArtifactPanel
            key={artifacts.open.id}
            artifact={artifacts.open}
            docked={docked}
            onClose={artifacts.close}
          />
        </View>
      )}
    </View>
  )
}

/**
 * Lo que el lector de pantalla dice solo (VoiceOver, TalkBack): cuando llega
 * la respuesta y cuando algo falla. Con vibración en el teléfono.
 */
function useAnnouncements(status: string, error: Error | undefined) {
  const previous = useRef(status)

  useEffect(() => {
    const was = previous.current
    previous.current = status
    if (was === "streaming" && status === "ready") {
      AccessibilityInfo.announceForAccessibility("Respuesta lista.")
    }
  }, [status])

  useEffect(() => {
    if (!error) return
    haptic("warning")
    AccessibilityInfo.announceForAccessibility(`Error: ${error.message}`)
  }, [error])
}

/**
 * Envía una vez el mensaje empezado en un proyecto, cuando cargan los modelos.
 * El ref evita el doble envío de Strict Mode.
 */
function useInitialPrompt(
  start: PendingStart | null,
  ready: boolean,
  send: (text: string, files: PendingStart["files"], skillId?: string) => void
) {
  const sent = useRef(false)

  useEffect(() => {
    if (!start || !ready || sent.current) return
    sent.current = true
    clearPendingStart()
    send(start.text, start.files, start.skillId)
  }, [start, ready, send])
}

/**
 * Qué artefacto está abierto. Se abre solo cuando la IA empieza a escribir
 * uno (una vez: si lo cierras, no vuelve a abrirse).
 */
function useArtifactPanel(messages: ChatMessage[], isWriting: boolean) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [autoOpenedId, setAutoOpenedId] = useState<string | null>(null)

  const artifacts = useMemo(() => chatArtifacts(messages), [messages])

  // Se ajusta al renderizar (sin efecto), como en la web.
  const writing = isWriting
    ? artifacts.findLast((artifact) => !artifact.complete)
    : undefined
  if (writing && writing.id !== autoOpenedId) {
    setAutoOpenedId(writing.id)
    setOpenId(writing.id)
  }

  return {
    open: artifacts.find((artifact) => artifact.id === openId) ?? null,
    openId,
    show: setOpenId,
    close: () => setOpenId(null)
  }
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  main: { flex: 1, minWidth: 0 },
  side: { width: "50%" },
  bottom: {
    width: "100%",
    maxWidth: LAYOUT.chatWidth,
    alignSelf: "center",
    paddingHorizontal: 16
  },
  disclaimer: { marginTop: 8, textAlign: "center" }
})
