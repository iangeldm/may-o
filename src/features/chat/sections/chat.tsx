"use client"

import type { ReactNode } from "react"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import type { Effort } from "@/libs/ai/efforts"
import type { Profile } from "@/types/profile"
import { ChatPlugsProvider } from "../hooks/use-chat-plugs"
import type {
  ChatFrameProps,
  ChatMessage,
  ChatPlugs,
  ChatProject,
  ChatShell
} from "../types"
import { Conversation } from "./conversation"

interface ChatProps {
  /** Sin id: conversación nueva (su id se crea aquí una vez, así no cambia al revalidar). */
  chatId?: string
  initialMessages: ChatMessage[]
  profile: Profile
  /** El proyecto de la conversación (o donde nace la nueva). */
  project?: ChatProject | null
  /** Mensaje para enviar al abrir (el cuadro rápido de un proyecto). */
  initialPrompt?: string
  /** Dibuja el marco de la app (sidebar y menú) alrededor; lo da el conector. */
  renderFrame: (frame: ChatFrameProps) => ReactNode
  /** Lo que llega de otras features (voz, herramientas, comandos). */
  plugs: ChatPlugs
}

/**
 * Pantalla del chat: el marco (sidebar) + la conversación. Guarda el estado
 * de la pantalla: la conversación nueva, el modelo y el esfuerzo.
 */
export function Chat({
  chatId,
  initialMessages,
  profile,
  project = null,
  initialPrompt,
  renderFrame,
  plugs
}: ChatProps) {
  const router = useRouter()
  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)

  const activeId = chatId ?? newChatId

  function startNewChat() {
    if (!chatId) setNewChatId(crypto.randomUUID())
  }

  function leaveDeleted(id: string) {
    if (id !== activeId) return
    startNewChat()
    router.push(SITE.routes.chat)
  }

  return (
    <ChatPlugsProvider plugs={plugs}>
      {renderFrame({
        activeChatId: activeId,
        onNewChat: startNewChat,
        onChatDeleted: leaveDeleted,
        children: (shell) => (
          <Conversation
            key={activeId}
            chatId={activeId}
            project={liveProject(shell, activeId, project)}
            projects={shell.projects}
            onMoveToProject={(projectId) => shell.moveChat(activeId, projectId)}
            initialPrompt={chatId ? undefined : initialPrompt}
            modelsLoading={shell.modelsLoading}
            initialMessages={initialMessages}
            models={shell.models}
            failedProviders={shell.failedProviders}
            modelId={modelId}
            onModelChange={setModelId}
            effort={effort}
            onEffortChange={setEffort}
            hasProvider={profile.providers.length > 0}
            onNeedKey={() => shell.openSettings("providers")}
            onFinished={(id, title) => shell.moveToTop(id, title, project)}
            onOpenSidebar={shell.openSidebar}
            onNewChat={startNewChat}
            title={shell.chats.find((chat) => chat.id === activeId)?.title}
            onRename={(title) => shell.rename(activeId, title)}
            onDelete={() => shell.remove(activeId)}
          />
        )
      })}
    </ChatPlugsProvider>
  )
}

/**
 * El proyecto de la conversación según el sidebar (cambia al moverla o al
 * borrar el proyecto); si aún no está en la lista, el que llegó del servidor.
 */
function liveProject(
  shell: ChatShell,
  chatId: string,
  fallback: ChatProject | null
): ChatProject | null {
  const chat = shell.chats.find((item) => item.id === chatId)
  const project = chat ? chat.project : fallback
  return shell.projects.find((item) => item.id === project?.id) ?? null
}
