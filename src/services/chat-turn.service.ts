import type { ToolSet } from "ai"
import { SITE } from "@/config/site"
import { messageText } from "@/libs/ai/messages"
import type { ProviderCredential } from "@/libs/ai/providers"
import { answerFacts, buildTitle } from "@/libs/chat/messages"
import { ChatModel } from "@/models/chat.model"
import { MessageModel } from "@/models/message.model"
import { ProjectModel } from "@/models/project.model"
import type {
  AnswerVersion,
  ChatMessage,
  PermissionMode,
  TurnTrigger
} from "@/types/chat"
import type { Profile } from "@/types/profile"
import { AttachmentService } from "./attachment.service"
import { BaseService } from "./base.service"
import { ChatContextService } from "./chat-context.service"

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

export interface PreparedTurn {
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
 * Lo que hace un turno antes de que el modelo escriba: crear la
 * conversación, guardar la pregunta (o, al regenerar, borrar la última
 * respuesta), leer el historial y armar las instrucciones. Copia de
 * `prepareTurn` (may-o-desktop/src/features/chat/libs/prepare-turn.ts).
 */
export class ChatTurnService extends BaseService {
  /** `null` si la conversación (o el proyecto) es de otra persona. */
  async prepare(input: TurnInput): Promise<PreparedTurn | null> {
    const { id, message, trigger, edit } = input
    const chats = this.model(ChatModel)
    const messages = this.model(MessageModel)
    const attachments = new AttachmentService(this.auth)

    // 1. La conversación y su proyecto: `projectId` solo cuenta al crearla.
    const chat = await chats.find(id)
    const projectId = chat ? chat.projectId : (input.projectId ?? null)
    const permissionMode = chat
      ? chat.permissionMode
      : (input.permissionMode ?? "manual")
    if (!chat) {
      const ownsProject =
        !projectId || (await this.model(ProjectModel).exists(projectId))
      if (!ownsProject) return null
      const created = await chats.create({
        id,
        title: buildTitle(message),
        projectId,
        permissionMode
      })
      if (!created) return null
    }

    /*
     * 2. La pregunta. Al editar, se borra desde ella en adelante y se guarda
     * con sus adjuntos de siempre (el cliente solo tiene URLs que vencen).
     */
    let versions: AnswerVersion[] = []
    if (trigger === "regenerate-message") {
      versions = await this.deleteLastAnswer(id)
    } else {
      const storedFiles = edit ? await messages.rewind(id, message.id) : []
      const question = storedFiles.length
        ? {
            ...message,
            parts: [
              ...storedFiles,
              ...message.parts.filter((part) => part.type !== "file")
            ]
          }
        : message
      await messages.save(id, await attachments.upload(id, question))
      await chats.touch(id)
    }

    // 3. El historial y las instrucciones.
    const history = await attachments.sign(await messages.list(id))
    const { system, tools } = await new ChatContextService(this.auth).build({
      profile: input.profile,
      chatId: id,
      projectId,
      skillId: input.skillId ?? null,
      question: messageText(history.findLast((item) => item.role === "user")),
      credentials: input.credentials,
      canUseTools: input.canUseTools,
      voice: Boolean(input.voice),
      autoApprove: permissionMode === "auto"
    })

    return {
      projectId,
      permissionMode,
      versions,
      messages: history,
      system,
      tools
    }
  }

  /**
   * Al regenerar: borra la última respuesta (si el último mensaje es de la
   * IA) y devuelve sus versiones, con ella al final, para que la nueva las
   * guarde.
   */
  private async deleteLastAnswer(chatId: string): Promise<AnswerVersion[]> {
    const messages = this.model(MessageModel)
    const last = await messages.findLast(chatId)
    if (last?.role !== "assistant") return []

    await messages.delete(last.id)

    const { versions = [], ...metadata } = last.metadata ?? {}
    const previous: AnswerVersion = {
      ...answerFacts(metadata),
      parts: last.parts,
      createdAt: metadata.createdAt ?? last.createdAt
    }
    // Solo las más recientes: cada versión pesa lo mismo que una respuesta.
    return [...versions, previous].slice(-SITE.limits.chat.answerVersions)
  }
}
