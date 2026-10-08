import { SITE } from "@/config/site"
import type { RequestAuth } from "@/types/auth"

const { bucket: BUCKET, signedUrlSeconds } = SITE.storage

/*
 * Los adjuntos del chat en Supabase Storage (bucket privado). Ruta:
 * <userId>/<chatId>/<uuid>-<nombre>; la primera carpeta es la persona, y las
 * políticas del bucket lo exigen.
 */
export class AttachmentModel {
  /** Sube un archivo y devuelve su ruta; `null` si falló. */
  static async upload(
    auth: RequestAuth,
    chatId: string,
    fileName: string,
    file: Blob,
    contentType: string
  ): Promise<string | null> {
    const path = `${auth.user.id}/${chatId}/${crypto.randomUUID()}-${fileName}`
    const { error } = await auth.supabase.storage
      .from(BUCKET)
      .upload(path, file, { contentType })
    return error ? null : path
  }

  /** Una URL temporal para ver el archivo; "" si no se pudo firmar. */
  static async sign(auth: RequestAuth, path: string): Promise<string> {
    const { data } = await auth.supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, signedUrlSeconds)
    return data?.signedUrl ?? ""
  }

  /** Varias URLs temporales en una llamada, en el mismo orden ("" si falló). */
  static async signMany(auth: RequestAuth, paths: string[]): Promise<string[]> {
    const { data } = await auth.supabase.storage
      .from(BUCKET)
      .createSignedUrls(paths, signedUrlSeconds)
    return paths.map((_, index) => data?.[index]?.signedUrl ?? "")
  }

  /** Las carpetas de conversaciones con adjuntos de la persona. */
  static async listChatFolders(auth: RequestAuth): Promise<string[]> {
    const { data } = await auth.supabase.storage.from(BUCKET).list(auth.user.id)
    return (data ?? []).map((folder) => folder.name)
  }

  /** Borra los adjuntos de una conversación. */
  static async deleteChat(auth: RequestAuth, chatId: string): Promise<void> {
    const folder = `${auth.user.id}/${chatId}`
    const { data: files } = await auth.supabase.storage
      .from(BUCKET)
      .list(folder)
    if (!files?.length) return

    await auth.supabase.storage
      .from(BUCKET)
      .remove(files.map((file) => `${folder}/${file.name}`))
  }
}
