import type { ToolSet } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { buildSystemPrompt } from "@/features/chat/server"
import { buildProjectContext, projectTools } from "@/features/projects/server"
import {
  buildSkillsPrompt,
  loadChatSkills,
  skillTools
} from "@/features/skills/server"
import {
  loadAllowedTools,
  loadMcpTools,
  webTools
} from "@/features/tools/server"
import { VOICE_PROMPT } from "@/features/voice/server"
import type { ProviderCredential } from "@/libs/ai/providers"
import type { Profile } from "@/types/profile"

/*
 * Conector del asistente: une chat ⇄ proyectos · skills · herramientas · voz.
 * Cada feature arma su parte (instrucciones o herramientas) y aquí se juntan
 * para una respuesta. `app/api/chat` lo usa.
 */

/** Todo lo que cambia las instrucciones y las herramientas de una respuesta. */
interface AssistantContextInput {
  profile: Profile
  chatId: string
  /** `null` si la conversación no está en un proyecto. */
  projectId: string | null
  /** La skill pedida con "/comando", si la hay. */
  skillId: string | null
  /** El último mensaje de la persona (para buscar en los documentos). */
  question: string
  credentials: ProviderCredential[]
  /** El modelo sabe usar herramientas. */
  canUseTools: boolean
  /** Viene del modo voz: respuesta corta y en texto plano. */
  voice: boolean
}

/** Las instrucciones y las herramientas de una respuesta. */
export interface AssistantContext {
  system: string
  /** `undefined` si el modelo no usa herramientas o no hay ninguna. */
  tools: ToolSet | undefined
}

/**
 * Arma una respuesta por capas. Instrucciones: May-O y la persona → el
 * proyecto (instrucciones, memoria, documentos) → las skills → el modo voz.
 * Herramientas (si el modelo las usa): web, skills, proyecto y MCP; las que
 * la persona permitió siempre ya no piden permiso. En modo voz no se ofrecen
 * las que aún lo piden (nadie ve el botón de aprobar).
 */
export async function buildAssistantContext({
  profile,
  chatId,
  projectId,
  skillId,
  question,
  credentials,
  canUseTools,
  voice
}: AssistantContextInput): Promise<AssistantContext> {
  const allowed = canUseTools ? await loadAllowedTools() : new Set<string>()
  const [project, skills, mcp] = await Promise.all([
    projectId
      ? buildProjectContext(projectId, chatId, question, credentials)
      : null,
    loadChatSkills(projectId, skillId),
    canUseTools ? loadMcpTools(allowed) : {}
  ])

  const system = [
    buildSystemPrompt(profile),
    project,
    buildSkillsPrompt(skills.available, skills.forced, canUseTools),
    voice && VOICE_PROMPT
  ]
    .filter(Boolean)
    .join("\n\n")

  if (!canUseTools) return { system, tools: undefined }

  const all: ToolSet = {
    ...webTools(),
    ...skillTools(skills.available),
    ...(projectId ? projectTools(projectId, credentials, allowed) : {}),
    ...mcp
  }
  const tools = Object.fromEntries(
    Object.entries(all)
      .filter(([, tool]) => !voice || !tool.needsApproval)
      .slice(0, SITE.ai.maxTools)
  )

  return { system, tools }
}
