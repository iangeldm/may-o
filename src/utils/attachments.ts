import { SITE } from "@/config/site"
import { HttpError } from "@/libs/errors/http-error"
import { AttachmentModel } from "@/models/attachment.model"
import type { RequestAuth } from "@/types/auth"
import type { ChatMessage } from "@/types/chat"

const { prefix: PREFIX } = SITE.storage

/*
 * Adjuntos del chat. El cliente manda "data:…"; se sube a Storage y el
 * mensaje guarda "storage:<ruta>"; para verlo se firma una URL temporal.
 */

/** Sube los adjuntos "data:" y devuelve el mensaje con sus rutas. */
export async function uploadAttachments(
  auth: RequestAuth,
  chatId: string,
  message: ChatMessage
): Promise<ChatMessage> {
  const parts = await Promise.all(
    message.parts.map(async (part) => {
      if (part.type !== "file" || !part.url.startsWith("data:")) return part

      const file = await (await fetch(part.url)).blob()
      const name = (part.filename ?? "archivo").replace(/[^\w.-]/g, "_")
      const path = await AttachmentModel.upload(
        auth,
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
export function signAttachments(
  auth: RequestAuth,
  messages: ChatMessage[]
): Promise<ChatMessage[]> {
  return Promise.all(
    messages.map(async (message) => ({
      ...message,
      parts: await Promise.all(
        message.parts.map(async (part) => {
          if (part.type !== "file" || !part.url.startsWith(PREFIX)) return part
          return {
            ...part,
            url: await AttachmentModel.sign(auth, part.url.slice(PREFIX.length))
          }
        })
      )
    }))
  )
}
