import "server-only"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { createClient } from "@/libs/supabase/server"
import type { ProjectChunk } from "../types"
import { embedQuery, pickEmbedder, toVector } from "./embeddings"

/**
 * Los trozos de documentos más relacionados con una pregunta: texto
 * completo siempre y, si hay clave de embeddings, también por significado.
 */
export async function searchProject(
  projectId: string,
  query: string,
  credentials: ProviderCredential[],
  count: number = SITE.limits.projects.retrievedChunks
): Promise<ProjectChunk[]> {
  const text = query.trim().slice(0, 2000)
  if (!text) return []

  const embedder = pickEmbedder(credentials)
  const vector = embedder ? await embedQuery(embedder, text) : null

  const supabase = await createClient()
  const { data } = await supabase.rpc("match_project_chunks", {
    p_project_id: projectId,
    p_query: text,
    p_embedding: vector ? toVector(vector) : undefined,
    p_embedding_model: vector ? embedder!.id : undefined,
    p_count: count
  })

  return (data ?? []).map((row) => ({
    fileName: row.file_name,
    position: row.position,
    content: row.content
  }))
}
