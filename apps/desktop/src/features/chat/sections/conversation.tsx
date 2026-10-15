"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ExperimentalPhaseMessage } from "@/components/experimental-phase-message"
import type { ChatProject, Shell } from "@/features/shell"
import { ReadAloudBar, VoiceCall, useReadAloud } from "@/features/voice"
import type { Effort } from "@/libs/ai/efforts"
import { messageText } from "@/libs/ai/messages"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { setPermissionMode } from "../actions/set-permission-mode"
import { ArtifactPanel } from "../components/artifacts/artifact-panel"
import { ChatForm } from "../components/composer/chat-form"
import { EmptyState } from "../components/empty-state"
import { ConversationHeader } from "../components/header/conversation-header"
import { MessageList } from "../components/messages/message-list"
import { RewindDialog } from "../components/messages/rewind-dialog"
import { useConversation } from "../hooks/use-conversation"
import { chatArtifacts, withoutArtifacts } from "../libs/artifacts"
import { type PendingStart, clearPendingStart } from "../libs/pending-start"
import { streamTitle } from "../libs/stream-title"
import type { ChatMessage, ConversationSpace, PermissionMode } from "../types"

interface ConversationProps {
  chatId: string
  /** El marco: modelos, proyectos, sidebar, Configuración y la lista de chats. */
  frame: Shell
  /** El proyecto de la conversación (o donde nace la nueva). */
  project: ChatProject | null
  initialMessages: ChatMessage[]
  /** El primer mensaje, si se empezó fuera del chat (se envía al abrir). */
  initialStart: PendingStart | null
  modelId: string
  onModelChange: (modelId: string) => void
  effort: Effort
  onEffortChange: (effort: Effort) => void
  hasProvider: boolean
  onNewChat: () => void
  /** El modo de permisos guardado de la conversación (una nueva: "manual"). */
  initialPermissionMode: PermissionMode
  /** En Work (o «Mayo · voz»): otra ruta, otro encabezado y guardado local. */
  space?: ConversationSpace
}

export function Conversation({
  chatId,
  frame,
  project,
  initialMessages,
  initialStart,
  modelId,
  onModelChange,
  effort,
  onEffortChange,
  hasProvider,
  onNewChat,
  initialPermissionMode,
  space
}: ConversationProps) {
  const { models, modelsLoading, failedProviders } = frame
  // Los modelos del navegador guardan en la base de datos: en Work no van.
  // Work y la voz: sin los del navegador y con los de este equipo.
  const chatModels = space
    ? (space.models ?? frame.workModels)
    : frame.chatModels
  const onNeedKey = () => frame.openSettings("providers")
  const [listening, setListening] = useState(false)
  const [inCall, setInCall] = useState(false)
  const readAloud = useReadAloud()
  const [permissionMode, setMode] = useState(initialPermissionMode)
  // «Volver aquí»: el mensaje elegido y el texto que vuelve al cuadro.
  const [rewindId, setRewindId] = useState<string | null>(null)
  const [draft, setDraft] = useState<{ text: string; nonce: number }>()
  const [forkError, setForkError] = useState("")

  // Si el modelo elegido quedó oculto en Configuración → Modelos, el automático.
  const model = chatModels.find((item) => item.id === modelId) ?? DEFAULT_MODEL
  // Los del navegador y los de este equipo (locales o clave propia) no usan la cuenta.
  const ready =
    hasProvider || model.source === "browser" || Boolean(model.local)
  const {
    messages,
    status,
    error,
    isBusy,
    queue,
    send,
    sendFromCall,
    stop,
    edit,
    truncate,
    regenerate,
    answerApproval,
    answerClarify,
    answerPlan,
    retry
  } = useConversation({
    chatId,
    initialMessages,
    model,
    effort,
    projectId: project?.id,
    permissionMode,
    route: space && {
      api: space.api,
      path: space.path,
      body: space.body,
      steer: space.steer
    },
    hasProvider: ready,
    onNeedKey,
    onFinished: (id, title) =>
      space ? space.onFinished(id, title) : frame.moveToTop(id, title, project),
    // El nombre llega en streaming; si falla, el inicio del primer mensaje.
    onFirstAnswer: async (fallbackTitle) => {
      const show = (title: string) =>
        space
          ? space.showTitle(chatId, title)
          : frame.showChatTitle(chatId, title)
      // Un modelo del navegador no corre en el servidor: queda el inicio del mensaje.
      if (model.source === "browser" || space?.titleFromMessage) {
        return show(fallbackTitle)
      }
      const title = await streamTitle(chatId, model.id, show, Boolean(space))
      if (!title) show(fallbackTitle)
    }
  })

  useInitialPrompt(initialStart, !modelsLoading, send)
  const artifacts = useArtifactPanel(messages, status === "streaming")

  const lastAnswer = messages.findLast((item) => item.role === "assistant")
  const info = { messages, maxTokens: model.contextLength, busy: isBusy }

  // Se ve al instante; si la conversación ya existe, queda guardado en ella.
  async function changePermissionMode(mode: PermissionMode) {
    const previous = permissionMode
    setMode(mode)
    const result = space
      ? await space.savePermissionMode(mode)
      : await setPermissionMode(chatId, mode)
    if (result.error) setMode(previous)
  }

  const composer = inCall ? (
    <VoiceCall
      busy={isBusy}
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
    <>
      {space?.composerTop?.(info)}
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
        needsKey={!ready}
        onNeedKey={onNeedKey}
        onSend={send}
        onStop={stop}
        onListeningChange={(isListening) => {
          setListening(isListening)
          if (isListening) readAloud.stop()
        }}
        onStartCall={() => {
          readAloud.stop()
          setInCall(true)
        }}
        onOpenSettings={frame.openSettings}
        permission={{
          mode: permissionMode,
          onChange: changePermissionMode,
          withPlan: Boolean(space?.planMode)
        }}
        extraCommands={space?.commands}
        draft={draft}
      />
    </>
  )

  return (
    <main className="flex min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <ExperimentalPhaseMessage />
        {space?.header(info) ?? (
          <ConversationHeader
            chatId={chatId}
            frame={frame}
            project={project}
            messages={messages}
            maxTokens={model.contextLength}
            onNewChat={onNewChat}
          />
        )}

        {messages.length === 0 ? (
          <EmptyState
            model={model}
            hasProvider={ready}
            listening={listening}
            showOrb={!inCall}
            onNeedKey={onNeedKey}
            onSuggestion={send}
            greeting={space?.empty}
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
              agent={
                space
                  ? {
                      onClarify: answerClarify,
                      // Ejecutar el plan cambia el modo antes de seguir.
                      onPlan: async (toolCallId, choice) => {
                        if (choice.choice !== "revise") {
                          await changePermissionMode(choice.choice)
                        }
                        answerPlan(toolCallId, choice)
                      },
                      retry,
                      onRewind: space.rewind ? setRewindId : undefined,
                      onFork: space.fork
                        ? (messageId) => {
                            setForkError("")
                            void space
                              .fork?.(messageId)
                              .then(
                                (result) =>
                                  result.error && setForkError(result.error)
                              )
                          }
                        : undefined
                    }
                  : undefined
              }
              readAloud={readAloud}
              openArtifactId={artifacts.openId}
              onOpenArtifact={artifacts.show}
            />
            <div className="mx-auto w-full max-w-3xl px-4 pb-4">
              {!inCall && <ReadAloudBar readAloud={readAloud} />}
              {forkError && (
                <p
                  role="alert"
                  className="mb-2 text-center text-sm text-destructive"
                >
                  {forkError}
                </p>
              )}
              {composer}
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Los modelos gratuitos pueden equivocarse. Verifica la
                información importante.
              </p>
            </div>
          </>
        )}
        {space?.bottom}
      </div>

      {space?.rewind && (
        <RewindDialog
          messageId={rewindId}
          rewind={space.rewind}
          onClose={() => setRewindId(null)}
          onDone={(messageId, text) => {
            setRewindId(null)
            truncate(messageId)
            setDraft({ text, nonce: Date.now() })
          }}
        />
      )}
      {space?.side?.(info)}
      {artifacts.open && (
        <ArtifactPanel
          key={artifacts.open.id}
          artifact={artifacts.open}
          onClose={artifacts.close}
        />
      )}
    </main>
  )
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
 * Qué artefacto está abierto en el panel. Se abre solo cuando la IA empieza a
 * escribir uno (una vez: si lo cierras, no vuelve a abrirse).
 */
function useArtifactPanel(messages: ChatMessage[], isWriting: boolean) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [autoOpenedId, setAutoOpenedId] = useState<string | null>(null)

  const artifacts = useMemo(() => chatArtifacts(messages), [messages])

  // Se ajusta al renderizar (sin efecto), como `useChatList` con la lista nueva.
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
