import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { artifactPrompt, artifactTool } from "@/libs/chat/artifact-tool"
import { limitTools } from "@/libs/chat/limit-tools"
import { buildSystemPrompt } from "@/libs/chat/system-prompt"
import { embedQuery, pickEmbedder, toVector } from "@/libs/projects/embeddings"
import { buildProjectPrompt } from "@/libs/projects/project-prompt"
import { type PromptSkill, buildSkillsPrompt } from "@/libs/skills/skill-prompt"
import { skillTools } from "@/libs/skills/skill-tools"
import { webTools } from "@/libs/tools/web-tools"
import { VOICE_PROMPT } from "@/libs/voice/voice-prompt"
import { ProjectModel } from "@/models/project.model"
import { SkillModel, type SkillRow } from "@/models/skill.model"
import { ToolPermissionModel } from "@/models/tool-permission.model"
import type { RequestAuth } from "@/types/auth"
import type { Profile } from "@/types/profile"
import type { ProjectChunk } from "@/types/project"
import { connectorTools } from "./connections"

/*
 * Las instrucciones y herramientas de una respuesta del chat: May-O →
 * artefactos (no en voz) → proyecto → skills → voz; herramientas de web,
 * skills, proyecto y conectores. Es `buildAssistantContext` de la web sin lo
 * que vive en el equipo de la persona (Work).
 */

/** Todo lo que cambia las instrucciones y las herramientas de una respuesta. */
export interface ChatContextInput {
  profile: Profile
  chatId: string
  projectId: string | null
  skillId: string | null
  /** El último mensaje de la persona (para buscar en los documentos). */
  question: string
  credentials: ProviderCredential[]
  canUseTools: boolean
  /** Viene del modo voz: respuesta corta y en texto plano. */
  voice: boolean
  /** Modo de permisos "auto": las herramientas se usan sin preguntar. */
  autoApprove: boolean
}

export async function buildChatContext(
  auth: RequestAuth,
  input: ChatContextInput
): Promise<{ system: string; tools: ToolSet | undefined }> {
  const { profile, projectId, canUseTools, voice, credentials } = input

  const allowed = canUseTools
    ? await ToolPermissionModel.allowed(auth)
    : new Set<string>()
  const [project, skills, connectors] = await Promise.all([
    projectId
      ? projectPrompt(
          auth,
          projectId,
          input.chatId,
          input.question,
          credentials
        )
      : null,
    loadChatSkills(auth, projectId, input.skillId),
    // Los conectores se arman con lo guardado: no esperan a ningún servidor.
    canUseTools ? connectorTools(auth, allowed) : {}
  ])

  const system = [
    buildSystemPrompt(profile, { voice }),
    !voice && artifactPrompt(canUseTools),
    project,
    buildSkillsPrompt(skills.available, skills.forced, canUseTools),
    voice && VOICE_PROMPT
  ]
    .filter(Boolean)
    .join("\n\n")

  if (!canUseTools) return { system, tools: undefined }

  // Los artefactos van primero, para que el tope de herramientas no los deje fuera.
  const all: ToolSet = {
    ...(voice ? {} : artifactTool()),
    ...webTools(),
    ...skillTools(skills.available, skills.forced),
    ...(projectId ? projectTools(auth, projectId, credentials, allowed) : {}),
    ...connectors
  }
  const usable = Object.fromEntries(
    Object.entries(all)
      .map(([name, item]): [string, typeof item] => [
        name,
        input.autoApprove ? { ...item, needsApproval: false } : item
      ])
      // En voz nadie ve el botón de permiso: sin las que lo piden.
      .filter(([, item]) => !voice || !item.needsApproval)
  )
  const { tools, left } = limitTools(usable, SITE.ai.maxTools)

  // Que no intente usar un conector que no cupo (y sepa qué decir).
  const note =
    left.length > 0 &&
    `Estos conectores están activos pero no caben en esta respuesta (demasiadas herramientas): ${left.join(", ")}. No intentes usarlos; si la persona los necesita, dile que apague en el "+" los conectores que no use ahora.`

  return { system: note ? `${system}\n\n${note}` : system, tools }
}

/**
 * Las skills de una respuesta: las activas, las del proyecto (aunque estén
 * apagadas) y la pedida con "/" (`skillId`).
 */
export async function loadChatSkills(
  auth: RequestAuth,
  projectId: string | null,
  skillId: string | null
): Promise<{ available: PromptSkill[]; forced: PromptSkill | null }> {
  const [enabled, fromProject, forced] = await Promise.all([
    SkillModel.listEnabled(auth),
    projectId ? SkillModel.listForProject(auth, projectId) : [],
    skillId ? SkillModel.find(auth, skillId) : null
  ])

  const byId = new Map<string, SkillRow>(
    [...enabled, ...fromProject].map((skill) => [skill.id, skill])
  )
  return { available: [...byId.values()], forced }
}

/**
 * Proyecto, documentos listos, otras conversaciones y trozos para el último
 * mensaje. `null` si el proyecto ya no existe.
 */
async function projectPrompt(
  auth: RequestAuth,
  projectId: string,
  chatId: string,
  question: string,
  credentials: ProviderCredential[]
): Promise<string | null> {
  const [project, fileNames, chatTitles, chunks] = await Promise.all([
    ProjectModel.findBrief(auth, projectId),
    ProjectModel.readyFileNames(auth, projectId),
    ProjectModel.otherChatTitles(auth, projectId, chatId),
    searchProject(auth, projectId, question, credentials)
  ])
  if (!project) return null

  return buildProjectPrompt({ ...project, fileNames, chatTitles, chunks })
}

/** Texto completo siempre y, con clave de embeddings, también por significado. */
async function searchProject(
  auth: RequestAuth,
  projectId: string,
  query: string,
  credentials: ProviderCredential[],
  count: number = SITE.limits.projects.retrievedChunks
): Promise<ProjectChunk[]> {
  const text = query.trim().slice(0, 2000)
  if (!text) return []

  const embedder = pickEmbedder(credentials)
  const vector = embedder ? await embedQuery(embedder, text) : null

  return ProjectModel.searchChunks(auth, {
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
 * Buscar en los documentos y guardar en la memoria (esta escribe, así que pide
 * permiso salvo que la persona la permitiera "siempre").
 */
function projectTools(
  auth: RequestAuth,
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
        const chunks = await searchProject(
          auth,
          projectId,
          query,
          credentials,
          8
        )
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
      execute: async ({ fact }) => {
        // Agrega una viñeta a la memoria del proyecto, sin pasar del máximo.
        const current = await ProjectModel.findMemory(auth, projectId)
        if (current === null) return { error: "El proyecto ya no existe." }

        const memory = [current, `- ${fact.trim()}`].filter(Boolean).join("\n")
        if (memory.length > SITE.limits.projects.memoryChars) {
          return {
            error: "La memoria del proyecto está llena. Edítala primero."
          }
        }

        const saved = await ProjectModel.updateMemory(auth, projectId, memory)
        if (!saved) return { error: "No pudimos guardar en la memoria." }
        return { saved: fact.trim() }
      }
    })
  }
}
