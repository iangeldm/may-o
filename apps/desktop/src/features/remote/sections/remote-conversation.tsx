"use client"

import { useRouter } from "next/navigation"
import { SITE } from "@/config/site"
import {
  type ChatMessage,
  Conversation,
  type ConversationSpace,
  type PermissionMode
} from "@/features/chat"
import { useFrame } from "@/features/shell"
import { setRemotePermission } from "../actions/set-remote-permission"
import { RemoteHeader } from "../components/remote-header"
import { remoteModelInfo } from "../libs/remote-model"

interface RemoteConversationProps {
  threadId: string
  title: string
  initialMessages: ChatMessage[]
  permissionMode: PermissionMode
  /** El modelo del agente en tu servidor ("proveedor:modelo"). */
  modelId: string | undefined
  serverName: string
  /** Allá sigue respondiendo un turno empezado antes (se ve al recargar). */
  running: boolean
}

/**
 * Una conversación con el agente de tu servidor: la de Work, pero responde
 * /api/remote (que la lleva a mayo serve) y todo queda guardado allá.
 */
export function RemoteConversation({
  threadId,
  title,
  initialMessages,
  permissionMode,
  modelId,
  serverName,
  running
}: RemoteConversationProps) {
  const router = useRouter()
  const frame = useFrame()
  const model = remoteModelInfo(modelId, serverName)

  const space: ConversationSpace = {
    api: SITE.routes.api.remote,
    path: SITE.routes.remote,
    body: {},
    header: () => (
      <RemoteHeader
        title={title || "Nueva conversación"}
        serverName={serverName}
        running={running}
        onOpenSidebar={frame.openSidebar}
      />
    ),
    savePermissionMode: (mode) => setRemotePermission(threadId, mode),
    steer: SITE.routes.api.remoteSteer,
    planMode: true,
    models: [model],
    titleFromMessage: true,
    onFinished: () => router.refresh(),
    showTitle: () => {},
    empty: {
      title: `¿Qué hacemos en ${serverName}?`,
      detail:
        "El agente de tu servidor trabaja allá, en tu carpeta, con sus claves y sus permisos. Lo que hablen queda guardado en el servidor.",
      suggestions: [
        "¿Qué hay en mi carpeta?",
        "¿Cuánto disco libre queda en el servidor?",
        "Recuérdame mañana a las 8 revisar el correo"
      ]
    }
  }

  return (
    <Conversation
      key={threadId}
      chatId={threadId}
      frame={frame}
      project={null}
      initialMessages={initialMessages}
      initialStart={null}
      modelId={model.id}
      onModelChange={() => {}}
      effort="medium"
      onEffortChange={() => {}}
      hasProvider
      onNewChat={() => router.push(SITE.routes.remote)}
      initialPermissionMode={permissionMode}
      space={space}
    />
  )
}
