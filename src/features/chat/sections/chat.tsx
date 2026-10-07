"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import {
  AppShell,
  type ChatProject,
  type Shell,
  type ShellData
} from "@/features/shell"
import type { Effort } from "@/libs/ai/efforts"
import { peekPendingStart, quickStart } from "../libs/pending-start"
import type { ChatMessage, PermissionMode } from "../types"
import { Conversation } from "./conversation"

interface ChatProps {
  /** Sin id: conversación nueva (su id se crea aquí una vez, así no cambia al revalidar). */
  chatId?: string
  initialMessages: ChatMessage[]
  shell: ShellData
  /** El proyecto de la conversación (o donde nace la nueva). */
  project?: ChatProject | null
  /** El modo de permisos guardado (una nueva empieza en "manual"). */
  permissionMode?: PermissionMode
  /** Una pregunta del invocador rápido del escritorio (se envía al abrir). */
  quickPrompt?: string
}

/** El marco + la conversación, con el modelo y el esfuerzo elegidos. */
export function Chat({
  chatId,
  initialMessages,
  shell,
  project = null,
  permissionMode = "manual",
  quickPrompt
}: ChatProps) {
  const router = useRouter()
  const [newChatId, setNewChatId] = useState(() => crypto.randomUUID())
  // Si se empezó en la página del proyecto (o en el invocador rápido), trae su
  // mensaje, modelo y esfuerzo.
  const [start, setStart] = useState(() => {
    if (chatId) return null
    const pending = peekPendingStart(project?.id)
    if (pending || !quickPrompt?.trim()) return pending
    const { defaultModel, defaultEffort } = shell.profile
    return quickStart(quickPrompt.trim(), defaultModel, defaultEffort)
  })
  const [modelId, setModelId] = useState(
    start?.modelId ?? shell.profile.defaultModel
  )
  const [effort, setEffort] = useState<Effort>(
    start?.effort ?? shell.profile.defaultEffort
  )

  const activeId = chatId ?? newChatId

  function startNewChat() {
    // La conversación nueva empieza vacía (el primer mensaje ya se envió).
    setStart(null)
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
          frame={frame}
          project={liveProject(frame, activeId, project)}
          initialMessages={initialMessages}
          initialStart={start}
          modelId={modelId}
          onModelChange={setModelId}
          effort={effort}
          onEffortChange={setEffort}
          hasProvider={shell.profile.providers.length > 0}
          onNewChat={startNewChat}
          initialPermissionMode={permissionMode}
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
