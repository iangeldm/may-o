import "server-only"
import { extractText as extractPdfText, getDocumentProxy } from "unpdf"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import type { createClient } from "@/libs/supabase/server"
import { chunkText } from "./chunk-text"
import { embedDocuments, pickEmbedder, toVector } from "./embeddings"
import { documentKind } from "./file-types"
import type { DocumentKind } from "./file-types"

type Supabase = Awaited<ReturnType<typeof createClient>>

// Trozos que se insertan por pedido a la base de datos.
const INSERT_BATCH = 100

interface ProcessFileInput {
  supabase: Supabase
  userId: string
  projectId: string
  fileId: string
  fileName: string
  storagePath: string
  credentials: ProviderCredential[]
}

/**
 * Texto → trozos → embeddings (si hay clave) → filas. Corre con `after` y
 * termina en `ready` o en `error`.
 */
export async function processProjectFile({
  supabase,
  userId,
  projectId,
  fileId,
  fileName,
  storagePath,
  credentials
}: ProcessFileInput): Promise<void> {
  try {
    const kind = documentKind(fileName)
    if (!kind) throw new ReadError("Este tipo de archivo no se puede leer.")

    const { data: file, error } = await supabase.storage
      .from(SITE.storage.projectFilesBucket)
      .download(storagePath)
    if (error || !file) throw new ReadError("No pudimos abrir el archivo.")

    const text = (await readText(file, kind)).slice(
      0,
      SITE.limits.projects.maxTextChars
    )
    const chunks = chunkText(text)
    if (chunks.length === 0) {
      throw new ReadError(
        "No encontramos texto. Si es un PDF escaneado, pásalo primero por OCR."
      )
    }

    const embedder = pickEmbedder(credentials)
    const vectors = embedder
      ? await embedDocuments(embedder, chunks).catch(() => null)
      : null

    const rows = chunks.map((content, position) => ({
      file_id: fileId,
      project_id: projectId,
      user_id: userId,
      position,
      content,
      embedding: vectors ? toVector(vectors[position]) : null,
      embedding_model: vectors ? embedder!.id : null
    }))
    for (let start = 0; start < rows.length; start += INSERT_BATCH) {
      const { error: insertError } = await supabase
        .from("project_chunks")
        .insert(rows.slice(start, start + INSERT_BATCH))
      if (insertError) throw new ReadError("No pudimos guardar el documento.")
    }

    await supabase
      .from("project_files")
      .update({ status: "ready", chunk_count: chunks.length, error: null })
      .eq("id", fileId)
  } catch (error) {
    await supabase
      .from("project_files")
      .update({
        status: "error",
        error:
          error instanceof ReadError
            ? error.message
            : "No pudimos leer el documento."
      })
      .eq("id", fileId)
  }
}

/** Un fallo con un motivo que se puede mostrar tal cual. */
class ReadError extends Error {}

async function readText(file: Blob, kind: "pdf" | "text"): Promise<string> {
  try {
    return await extractText(file, kind)
  } catch {
    throw new ReadError(
      "No pudimos sacar el texto. ¿El PDF está protegido o dañado?"
    )
  }
}

/** El texto de un documento: PDF con `unpdf`; el resto se lee tal cual. */
async function extractText(file: Blob, kind: DocumentKind): Promise<string> {
  if (kind === "text") return file.text()

  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
  const { text } = await extractPdfText(pdf, { mergePages: true })
  return text
}
