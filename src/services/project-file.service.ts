import { extractText as extractPdfText, getDocumentProxy } from "unpdf"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { SAVE_ERROR } from "@/libs/errors/http-error"
import { logger } from "@/libs/logger"
import { chunkText } from "@/libs/projects/chunk-text"
import {
  embedDocuments,
  pickEmbedder,
  toVector
} from "@/libs/projects/embeddings"
import {
  type DocumentKind,
  documentKind,
  storageType
} from "@/libs/projects/file-types"
import { ProjectFileModel } from "@/models/project-file.model"
import { ProjectModel } from "@/models/project.model"
import type { ActionResult } from "@/types/action-result"
import { BaseService } from "./base.service"
import { CredentialService } from "./credential.service"

const { filesPerProject, fileSizeMb, maxTextChars } = SITE.limits.projects

/** Un archivo recibido por la ruta (multer lo deja en memoria). */
export interface UploadedFile {
  name: string
  size: number
  buffer: Buffer
}

/** Un fallo con un motivo que se puede mostrar tal cual. */
class ReadError extends Error {}

/*
 * Los documentos de un proyecto: subir y leer (texto → trozos → embeddings si
 * hay clave → filas). Responde en cuanto el archivo está en Storage; la
 * lectura sigue después y termina en `ready` o en `error`.
 */
export class ProjectFileService extends BaseService {
  async upload(projectId: string, file: UploadedFile): Promise<ActionResult> {
    if (file.size === 0) return { error: "Elige un archivo." }
    if (!documentKind(file.name)) {
      return { error: `“${file.name}” no es PDF ni texto.` }
    }
    if (file.size > fileSizeMb * 1024 * 1024) {
      return { error: `“${file.name}” pesa más de ${fileSizeMb} MB.` }
    }
    if (!(await this.model(ProjectModel).exists(projectId))) {
      return { error: "No encontramos ese proyecto." }
    }

    const files = this.model(ProjectFileModel)
    if ((await files.count(projectId)) >= filesPerProject) {
      return {
        error: `Un proyecto puede tener hasta ${filesPerProject} documentos.`
      }
    }

    const fileId = crypto.randomUUID()
    const safeName = file.name.replace(/[^\w.-]/g, "_")
    const storagePath = `${this.userId}/${projectId}/${fileId}-${safeName}`
    const mime = storageType(file.name)

    const blob = new Blob([new Uint8Array(file.buffer)], { type: mime })
    const uploaded = await files.uploadFile(storagePath, blob, mime)
    if (!uploaded) return { error: `No pudimos subir “${file.name}”.` }

    const inserted = await files.insert({
      id: fileId,
      projectId,
      name: file.name,
      mime,
      size: file.size,
      storagePath
    })
    if (!inserted) return { error: SAVE_ERROR }

    // La lectura sigue después de responder (en Next era `after`).
    const credentials = await new CredentialService(this.auth).list()
    void this.process({
      projectId,
      fileId,
      fileName: file.name,
      storagePath,
      credentials
    })

    return {}
  }

  private async process(input: {
    projectId: string
    fileId: string
    fileName: string
    storagePath: string
    credentials: ProviderCredential[]
  }): Promise<void> {
    const files = this.model(ProjectFileModel)
    try {
      const kind = documentKind(input.fileName)
      if (!kind) throw new ReadError("Este tipo de archivo no se puede leer.")

      const file = await files.download(input.storagePath)
      if (!file) throw new ReadError("No pudimos abrir el archivo.")

      const text = (await readText(file, kind)).slice(0, maxTextChars)
      const chunks = chunkText(text)
      if (chunks.length === 0) {
        throw new ReadError(
          "No encontramos texto. Si es un PDF escaneado, pásalo primero por OCR."
        )
      }

      const embedder = pickEmbedder(input.credentials)
      const vectors = embedder
        ? await embedDocuments(embedder, chunks).catch(() => null)
        : null

      const saved = await files.insertChunks(
        input.projectId,
        input.fileId,
        chunks.map((content, position) => ({
          position,
          content,
          embedding: vectors ? toVector(vectors[position]) : null,
          embeddingModel: vectors && embedder ? embedder.id : null
        }))
      )
      if (!saved) throw new ReadError("No pudimos guardar el documento.")

      await files.markReady(input.fileId, chunks.length)
    } catch (error) {
      if (!(error instanceof ReadError)) {
        logger.error({ err: error, fileId: input.fileId }, "Falló un documento")
      }
      await files
        .markError(
          input.fileId,
          error instanceof ReadError
            ? error.message
            : "No pudimos leer el documento."
        )
        .catch(() => undefined)
    }
  }
}

async function readText(file: Blob, kind: DocumentKind): Promise<string> {
  try {
    if (kind === "text") return await file.text()
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
    const { text } = await extractPdfText(pdf, { mergePages: true })
    return text
  } catch {
    throw new ReadError(
      "No pudimos sacar el texto. ¿El PDF está protegido o dañado?"
    )
  }
}
