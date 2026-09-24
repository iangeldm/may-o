import { type ToolSet, tool } from "ai"
import "server-only"
import { z } from "zod"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { createClient } from "@/libs/supabase/server"
import { searchProject } from "./search-project"

/**
 * Herramientas de un chat de proyecto: buscar en sus documentos (además de
 * la búsqueda automática de cada mensaje) y guardar un dato en su memoria.
 * Guardar escribe, así que pide permiso antes (salvo que la persona la haya
 * permitido siempre).
 */
export function projectTools(
  projectId: string,
  credentials: ProviderCredential[],
  allowed: Set<string>
): ToolSet {
  return {
    search_documents: tool({
      description:
        "Busca en los documentos del proyecto. Úsala si los fragmentos que ya tienes no alcanzan o la persona pide algo concreto de sus archivos.",
      inputSchema: z.object({
        query: z.string().describe("Qué buscar, con palabras clave")
      }),
      execute: async ({ query }) => {
        const chunks = await searchProject(projectId, query, credentials, 8)
        if (chunks.length === 0) return { results: [], note: "Sin resultados." }
        return {
          results: chunks.map((chunk) => ({
            cita: `[${chunk.fileName} · parte ${chunk.position + 1}]`,
            texto: chunk.content
          }))
        }
      }
    }),
    remember: tool({
      description:
        "Guarda en la memoria del proyecto un dato, decisión o preferencia que la persona quiere que recuerdes en todas las conversaciones del proyecto.",
      inputSchema: z.object({
        fact: z.string().describe("El dato, en una frase corta")
      }),
      needsApproval: !allowed.has("remember"),
      execute: async ({ fact }) => rememberFact(projectId, fact)
    })
  }
}

/** Agrega una viñeta a la memoria del proyecto, sin pasar del máximo. */
async function rememberFact(projectId: string, fact: string) {
  const supabase = await createClient()
  const { data: project } = await supabase
    .from("projects")
    .select("memory")
    .eq("id", projectId)
    .maybeSingle()
  if (!project) return { error: "El proyecto ya no existe." }

  const line = `- ${fact.trim()}`
  const memory = [project.memory, line].filter(Boolean).join("\n")
  if (memory.length > SITE.limits.projects.memoryChars) {
    return { error: "La memoria del proyecto está llena. Edítala primero." }
  }

  const { error } = await supabase
    .from("projects")
    .update({ memory, memory_updated_at: new Date().toISOString() })
    .eq("id", projectId)
  if (error) return { error: "No pudimos guardar en la memoria." }
  return { saved: fact.trim() }
}
