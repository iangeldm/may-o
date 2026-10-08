import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { embedQuery, pickEmbedder, toVector } from "@/libs/projects/embeddings"
import { buildProjectPrompt } from "@/libs/projects/project-prompt"
import { ProjectModel } from "@/models/project.model"
import type { ProjectChunk } from "@/types/project"
import { BaseService } from "./base.service"

/*
 * Lo que un proyecto le aporta a una respuesta: sus instrucciones, memoria y
 * documentos en el prompt, y las herramientas para buscar en ellos y recordar.
 */
export class ProjectContextService extends BaseService {
  /**
   * Proyecto, documentos listos, otras conversaciones y trozos para el último
   * mensaje. `null` si el proyecto ya no existe.
   */
  async buildPrompt(
    projectId: string,
    chatId: string,
    question: string,
    credentials: ProviderCredential[]
  ): Promise<string | null> {
    const projects = this.model(ProjectModel)
    const [project, fileNames, chatTitles, chunks] = await Promise.all([
      projects.findBrief(projectId),
      projects.readyFileNames(projectId),
      projects.otherChatTitles(projectId, chatId),
      this.search(projectId, question, credentials)
    ])
    if (!project) return null

    return buildProjectPrompt({ ...project, fileNames, chatTitles, chunks })
  }

  /** Texto completo siempre y, con clave de embeddings, también por significado. */
  async search(
    projectId: string,
    query: string,
    credentials: ProviderCredential[],
    count: number = SITE.limits.projects.retrievedChunks
  ): Promise<ProjectChunk[]> {
    const text = query.trim().slice(0, 2000)
    if (!text) return []

    const embedder = pickEmbedder(credentials)
    const vector = embedder ? await embedQuery(embedder, text) : null

    return this.model(ProjectModel).searchChunks({
      projectId,
      query: text,
      count,
      embedding:
        vector && embedder
          ? { vector: toVector(vector), model: embedder.id }
          : undefined
    })
  }

  /**
   * Buscar en los documentos y guardar en la memoria (esta escribe, así que
   * pide permiso salvo que la persona la permitiera "siempre").
   */
  tools(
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
          const chunks = await this.search(projectId, query, credentials, 8)
          if (chunks.length === 0) {
            return { results: [], note: "Sin resultados." }
          }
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
        execute: async ({ fact }) => this.rememberFact(projectId, fact)
      })
    }
  }

  /** Agrega una viñeta a la memoria del proyecto, sin pasar del máximo. */
  private async rememberFact(projectId: string, fact: string) {
    const projects = this.model(ProjectModel)
    const current = await projects.findMemory(projectId)
    if (current === null) return { error: "El proyecto ya no existe." }

    const memory = [current, `- ${fact.trim()}`].filter(Boolean).join("\n")
    if (memory.length > SITE.limits.projects.memoryChars) {
      return { error: "La memoria del proyecto está llena. Edítala primero." }
    }

    const saved = await projects.updateMemory(projectId, memory)
    if (!saved) return { error: "No pudimos guardar en la memoria." }
    return { saved: fact.trim() }
  }
}
