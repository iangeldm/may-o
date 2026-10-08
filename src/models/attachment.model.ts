import { SITE } from "@/config/site"
import { BaseModel } from "./base.model"

const { bucket: BUCKET, signedUrlSeconds } = SITE.storage

/*
 * Los adjuntos del chat en Supabase Storage (bucket privado). Ruta:
 * <userId>/<chatId>/<uuid>-<nombre>; la primera carpeta es la persona, y las
 * políticas del bucket lo exigen.
 */
export class AttachmentModel extends BaseModel {
  /** Sube un archivo y devuelve su ruta; `null` si falló. */
  async upload(
    chatId: string,
    fileName: string,
    file: Blob,
    contentType: string
  ): Promise<string | null> {
    const path = `${this.userId}/${chatId}/${crypto.randomUUID()}-${fileName}`
    const { error } = await this.db.storage
      .from(BUCKET)
      .upload(path, file, { contentType })
    return error ? null : path
  }

  /** Una URL temporal para ver el archivo; "" si no se pudo firmar. */
  async sign(path: string): Promise<string> {
    const { data } = await this.db.storage
      .from(BUCKET)
      .createSignedUrl(path, signedUrlSeconds)
    return data?.signedUrl ?? ""
  }
}
