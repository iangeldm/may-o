import { createGoogleGenerativeAI } from "@ai-sdk/google"
import { createOpenAI } from "@ai-sdk/openai"
import { type EmbeddingModel, type JSONValue, embed, embedMany } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"

/*
 * Embeddings de documentos (búsqueda por significado). Solo si la persona
 * conectó OpenAI o Google; sin ellos la búsqueda es solo de texto completo.
 * Los dos se piden con el mismo tamaño para que quepan en la misma columna.
 */

const DIMENSIONS = SITE.ai.embeddingDimensions

/** El modelo elegido y cómo pedirle vectores de documento o de pregunta. */
export interface Embedder {
  /** Se guarda con cada trozo: solo se comparan vectores del mismo modelo. */
  id: string
  model: EmbeddingModel
  options: (
    use: "document" | "query"
  ) => Record<string, Record<string, JSONValue>>
}

/** OpenAI primero, luego Google; `null` si no hay ninguno. */
export function pickEmbedder(
  credentials: ProviderCredential[]
): Embedder | null {
  const openai = credentials.find((item) => item.provider === "openai")
  if (openai) {
    return {
      id: "openai:text-embedding-3-small",
      model: createOpenAI({ apiKey: openai.apiKey }).embeddingModel(
        "text-embedding-3-small"
      ),
      options: () => ({ openai: { dimensions: DIMENSIONS } })
    }
  }

  const google = credentials.find((item) => item.provider === "google")
  if (google) {
    return {
      id: "google:gemini-embedding-001",
      model: createGoogleGenerativeAI({ apiKey: google.apiKey }).embeddingModel(
        "gemini-embedding-001"
      ),
      options: (use) => ({
        google: {
          outputDimensionality: DIMENSIONS,
          taskType:
            use === "document" ? "RETRIEVAL_DOCUMENT" : "RETRIEVAL_QUERY"
        }
      })
    }
  }

  return null
}

/** Vectores de los trozos de un documento. */
export async function embedDocuments(
  embedder: Embedder,
  texts: string[]
): Promise<number[][]> {
  const { embeddings } = await embedMany({
    model: embedder.model,
    values: texts,
    providerOptions: embedder.options("document"),
    maxParallelCalls: 2
  })
  return embeddings
}

/** Vector de una pregunta; `null` si falla (se busca solo por texto). */
export async function embedQuery(
  embedder: Embedder,
  text: string
): Promise<number[] | null> {
  try {
    const { embedding } = await embed({
      model: embedder.model,
      value: text,
      providerOptions: embedder.options("query"),
      maxRetries: 0
    })
    return embedding
  } catch {
    return null
  }
}

/** Así recibe pgvector un vector: "[0.1,0.2,…]". */
export function toVector(values: number[]): string {
  return `[${values.join(",")}]`
}
