"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import type { Effort } from "@/libs/ai/efforts"
import { peekPendingStart } from "../libs/pending-start"
import type { ChatMessage, ChatProject, ShellData } from "../types"
import { AppShell, type Shell } from "./app-shell"
import { Conversation } from "./conversation"

interface ChatProps {
  /** Sin id: conversación nueva (su id se crea aquí una vez, así no cambia al revalidar). */
  chatId?: string
  initialMessages: ChatMessage[]
  shell: ShellData
  /** El proyecto de la conversación (o donde nace la nueva). */
  project?: ChatProject | null
}

/** El marco + la conversación, con el modelo y el esfuerzo elegidos. */
export function Chat({
  chatId,
  initialMessages,
  shell,
  project = null
}: ChatProps) {
  const router = useRouter()
  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  // Si se empezó en la página del proyecto, trae su mensaje, modelo y esfuerzo.
  const [start] = useState(() =>
    chatId ? null : peekPendingStart(project?.id)
  )
  const [modelId, setModelId] = useState(
    start?.modelId ?? shell.profile.defaultModel
  )
  const [effort, setEffort] = useState<Effort>(
    start?.effort ?? shell.profile.defaultEffort
  )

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
    <AppShell
      data={shell}
      activeChatId={activeId}
      onNewChat={startNewChat}
      onChatDeleted={leaveDeleted}
    >
      {(frame) => (
        <Conversation
          key={activeId}
          chatId={activeId}
          project={liveProject(frame, activeId, project)}
          projects={frame.projects}
          onMoveToProject={(projectId) => frame.moveChat(activeId, projectId)}
          initialStart={start}
          modelsLoading={frame.modelsLoading}
          initialMessages={initialMessages}
          models={frame.models}
          failedProviders={frame.failedProviders}
          modelId={modelId}
          onModelChange={setModelId}
          effort={effort}
          onEffortChange={setEffort}
          hasProvider={shell.profile.providers.length > 0}
          onNeedKey={() => frame.openSettings("providers")}
          onFinished={(id, title) => frame.moveToTop(id, title, project)}
          onOpenSidebar={frame.openSidebar}
          onNewChat={startNewChat}
          title={frame.chats.find((chat) => chat.id === activeId)?.title}
          onRename={(title) => frame.rename(activeId, title)}
          onDelete={() => frame.remove(activeId)}
        />
      )}
    </AppShell>
  )
}

/**
 * El del sidebar (cambia al moverla o al borrar el proyecto); si aún no está,
 * el que llegó del servidor.
 */
function liveProject(
  frame: Shell,
  chatId: string,
  fallback: ChatProject | null
): ChatProject | null {
  const chat = frame.chats.find((item) => item.id === chatId)
  const project = chat ? chat.project : fallback
  return frame.projects.find((item) => item.id === project?.id) ?? null
}
