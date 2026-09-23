import "server-only"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"
import type { ChatMessage } from "../types"

/*
 * Adjuntos en Supabase Storage. El navegador manda "data:…"; se sube y el
 * mensaje guarda "storage:<ruta>"; para verlo se firma una URL temporal.
 * Ruta: <userId>/<chatId>/<uuid>-<nombre>.
 */

const { bucket: BUCKET, prefix: PREFIX, signedUrlSeconds } = SITE.storage

/** Sube los adjuntos "data:" y devuelve el mensaje con sus rutas. */
export async function uploadAttachments(
  userId: string,
  chatId: string,
  message: ChatMessage
): Promise<ChatMessage> {
  const supabase = await createClient()

  const parts = await Promise.all(
    message.parts.map(async (part) => {
      if (part.type !== "file" || !part.url.startsWith("data:")) return part

      const file = await (await fetch(part.url)).blob()
      const name = (part.filename ?? "archivo").replace(/[^\w.-]/g, "_")
      const path = `${userId}/${chatId}/${crypto.randomUUID()}-${name}`

      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { contentType: part.mediaType })
      if (error) throw new Error("No se pudo guardar el adjunto.")

      return { ...part, url: PREFIX + path }
    })
  )

  return { ...message, parts }
}

/** Cambia cada "storage:<ruta>" por una URL firmada. */
export async function signAttachments(
  messages: ChatMessage[]
): Promise<ChatMessage[]> {
  const supabase = await createClient()

  return Promise.all(
    messages.map(async (message) => ({
      ...message,
      parts: await Promise.all(
        message.parts.map(async (part) => {
          if (part.type !== "file" || !part.url.startsWith(PREFIX)) return part

          const { data } = await supabase.storage
            .from(BUCKET)
            .createSignedUrl(part.url.slice(PREFIX.length), signedUrlSeconds)

          return { ...part, url: data?.signedUrl ?? "" }
        })
      )
    }))
  )
}

/** Borra los adjuntos de un chat. */
export async function deleteAttachments(
  userId: string,
  chatId: string
): Promise<void> {
  const supabase = await createClient()
  const folder = `${userId}/${chatId}`

  const { data: files } = await supabase.storage.from(BUCKET).list(folder)
  if (!files?.length) return

  await supabase.storage
    .from(BUCKET)
    .remove(files.map((file) => `${folder}/${file.name}`))
}
