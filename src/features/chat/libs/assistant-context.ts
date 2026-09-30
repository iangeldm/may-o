import type { ToolSet } from "ai"
import "server-only"
import { SITE } from "@/config/site"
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
import { artifactPrompt, artifactTool } from "./artifact-tool"
import { limitTools } from "./limit-tools"
import { buildSystemPrompt } from "./system-prompt"

/** Todo lo que cambia las instrucciones y las herramientas de una respuesta. */
interface AssistantContextInput {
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
  autoApprove?: boolean
}

export interface AssistantContext {
  system: string
  /** `undefined` si el modelo no usa herramientas o no hay ninguna. */
  tools: ToolSet | undefined
}

/**
 * Instrucciones: May-O → artefactos (no en voz) → proyecto → skills → voz. Herramientas: web, skills,
 * proyecto y MCP; en voz, sin las que piden permiso (nadie ve el botón).
 */
export async function buildAssistantContext({
  profile,
  chatId,
  projectId,
  skillId,
  question,
  credentials,
  canUseTools,
  voice,
  autoApprove = false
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
    ...skillTools(skills.available),
    ...(projectId ? projectTools(projectId, credentials, allowed) : {}),
    ...mcp
  }
  const usable = Object.fromEntries(
    Object.entries(all)
      .map(([name, tool]): [string, typeof tool] => [
        name,
        autoApprove ? { ...tool, needsApproval: false } : tool
      ])
      .filter(([, tool]) => !voice || !tool.needsApproval)
  )
  const { tools, left } = limitTools(usable, SITE.ai.maxTools)

  // Que no intente usar un conector que no cupo (y sepa qué decir).
  const note =
    left.length > 0 &&
    `Estos conectores están activos pero no caben en esta respuesta (demasiadas herramientas): ${left.join(", ")}. No intentes usarlos; si la persona los necesita, dile que apague en el "+" los conectores que no use ahora.`

  return {
    system: note
      ? `${system}

${note}`
      : system,
    tools
  }
}
