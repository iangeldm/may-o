import { SITE } from "@/config/site"
import { HttpError } from "@/libs/errors/http-error"
import { AttachmentModel } from "@/models/attachment.model"
import type { ChatMessage } from "@/types/chat"
import { BaseService } from "./base.service"

const { prefix: PREFIX } = SITE.storage

/*
 * Adjuntos del chat. El cliente manda "data:…"; se sube a Storage y el
 * mensaje guarda "storage:<ruta>"; para verlo se firma una URL temporal.
 */
export class AttachmentService extends BaseService {
  /** Sube los adjuntos "data:" y devuelve el mensaje con sus rutas. */
  async upload(chatId: string, message: ChatMessage): Promise<ChatMessage> {
    const attachments = this.model(AttachmentModel)

    const parts = await Promise.all(
      message.parts.map(async (part) => {
        if (part.type !== "file" || !part.url.startsWith("data:")) return part

        const file = await (await fetch(part.url)).blob()
        const name = (part.filename ?? "archivo").replace(/[^\w.-]/g, "_")
        const path = await attachments.upload(
          chatId,
          name,
          file,
          part.mediaType
        )
        if (!path) throw HttpError.badGateway("No se pudo guardar el adjunto.")

        return { ...part, url: PREFIX + path }
      })
    )

    return { ...message, parts }
  }

  /** Cambia cada "storage:<ruta>" por una URL firmada. */
  sign(messages: ChatMessage[]): Promise<ChatMessage[]> {
    const attachments = this.model(AttachmentModel)

    return Promise.all(
      messages.map(async (message) => ({
        ...message,
        parts: await Promise.all(
          message.parts.map(async (part) => {
            if (part.type !== "file" || !part.url.startsWith(PREFIX)) {
              return part
            }
            return {
              ...part,
              url: await attachments.sign(part.url.slice(PREFIX.length))
            }
          })
        )
      }))
    )
  }
}
