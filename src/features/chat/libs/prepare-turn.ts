import type { ToolSet } from "ai"
import "server-only"
import { messageText } from "@/libs/ai/messages"
import type { ProviderCredential } from "@/libs/ai/providers"
import type { Profile } from "@/types/profile"
import { createChat } from "../actions/create-chat"
import { deleteLastAnswer } from "../actions/delete-last-answer"
import { getChat } from "../actions/get-chat"
import { getMessages } from "../actions/get-messages"
import { rewindChat } from "../actions/rewind-chat"
import { saveMessage } from "../actions/save-message"
import type {
  AnswerVersion,
  ChatMessage,
  PermissionMode,
  TurnTrigger
} from "../types"
import { buildAssistantContext } from "./assistant-context"
import { uploadAttachments } from "./attachments"
import { buildTitle } from "./messages"

/** Lo que pide un turno: el último mensaje y cómo se envió. */
export interface TurnInput {
  profile: Profile
  id: string
  message: ChatMessage
  trigger: TurnTrigger
  /** Solo cuentan al crear la conversación. */
  projectId?: string
  permissionMode?: PermissionMode
  skillId?: string
  /** `message` reemplaza a uno que ya existe (editaste tu pregunta). */
  edit?: boolean
  voice?: boolean
  canUseTools: boolean
  credentials: ProviderCredential[]
}

interface PreparedTurn {
  /** El proyecto de la conversación (lo decide la guardada). */
  projectId: string | null
  permissionMode: PermissionMode
  /** Al regenerar: las respuestas anteriores, que guarda la nueva. */
  versions: AnswerVersion[]
  /** Todo el historial, con la pregunta ya guardada. */
  messages: ChatMessage[]
  system: string
  tools: ToolSet | undefined
}

/**
 * Lo que hace un turno antes de que el modelo escriba: crear la conversación,
 * guardar la pregunta (o, al regenerar, borrar la última respuesta), leer el
 * historial y armar las instrucciones. Lo usan `/api/chat` y los modelos del
 * navegador. `null` si la conversación (o el proyecto) es de otra persona.
 */
export async function prepareTurn(
  input: TurnInput
): Promise<PreparedTurn | null> {
  const { profile, id, message, trigger, edit } = input

  // La conversación y su proyecto: `projectId` solo cuenta al crearla.
  const chat = await getChat(id)
  const projectId = chat
    ? (chat.project?.id ?? null)
    : (input.projectId ?? null)
  const permissionMode = chat
    ? chat.permissionMode
    : (input.permissionMode ?? "manual")
  if (!chat) {
    const created = await createChat(
      id,
      buildTitle(message),
      projectId,
      permissionMode
    )
    if (!created) return null
  }

  /*
   * Al editar, se borra desde la pregunta en adelante y se guarda con sus
   * adjuntos de siempre (el navegador solo tiene enlaces firmados que vencen).
   */
  let versions: AnswerVersion[] = []
  if (trigger === "regenerate-message") {
    versions = await deleteLastAnswer(id)
  } else {
    const storedFiles = edit ? await rewindChat(id, message.id) : []
    const question = storedFiles.length
      ? {
          ...message,
          parts: [
            ...storedFiles,
            ...message.parts.filter((part) => part.type !== "file")
          ]
        }
      : message
    await saveMessage(id, await uploadAttachments(profile.id, id, question))
  }

  const messages = await getMessages(id)
  const { system, tools } = await buildAssistantContext({
    profile,
    chatId: id,
    projectId,
    skillId: input.skillId ?? null,
    question: messageText(messages.findLast((item) => item.role === "user")),
    credentials: input.credentials,
    canUseTools: input.canUseTools,
    voice: Boolean(input.voice),
    autoApprove: permissionMode === "auto"
  })

  return {
    projectId,
    permissionMode,
    versions,
    messages,
    system,
    tools
  }
}
