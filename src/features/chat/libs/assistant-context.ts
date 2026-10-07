import type { ToolSet } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { DESKTOP_PROMPT, desktopTools } from "@/features/assistant/server"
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
import { isWorkTool, workPrompt, workTools } from "@/features/work/server"
import type { ProviderCredential } from "@/libs/ai/providers"
import type { Profile } from "@/types/profile"
import { artifactPrompt, artifactTool } from "./artifact-tool"
import { limitTools } from "./limit-tools"
import { buildSystemPrompt } from "./system-prompt"

// Lo del agente que no sirve al hablar (servidores, editar código, grep).
const VOICE_HIDDEN = new Set([
  "fs_edit",
  "fs_grep",
  "fs_find",
  "sh_start",
  "sh_read",
  "sh_stop",
  "sys_info"
])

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
  /**
   * Viene del asistente de voz del escritorio: herramientas del computador, y
   * las que piden permiso se quedan (el asistente pregunta en voz alta).
   */
  desktop?: boolean
  /**
   * El agente del PC (Work o el asistente de voz): archivos, terminal y
   * sistema, en esa carpeta de trabajo (`null` = la carpeta de la persona),
   * con su punto de restauración (Deshacer) y dónde guardar capturas.
   */
  work?: Omit<Parameters<typeof workTools>[0], "mode" | "allowed">
  /** Modo de permisos "auto": las herramientas se usan sin preguntar. */
  autoApprove?: boolean
}

interface AssistantContext {
  system: string
  /** `undefined` si el modelo no usa herramientas o no hay ninguna. */
  tools: ToolSet | undefined
}

/**
 * Instrucciones: May-O → artefactos (no en voz) → proyecto → skills → voz →
 * escritorio. Herramientas: computador (asistente del escritorio), web, skills,
 * proyecto y MCP; en voz, sin las que piden permiso (nadie ve el botón), salvo
 * en el asistente del escritorio, que las confirma en voz alta.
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
  desktop = false,
  work,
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
    buildSystemPrompt(profile, { voice }),
    !voice && artifactPrompt(canUseTools),
    project,
    buildSkillsPrompt(skills.available, skills.forced, canUseTools),
    voice && VOICE_PROMPT,
    desktop && DESKTOP_PROMPT,
    work && workPrompt(work.workspace ?? "tu carpeta personal", { voice })
  ]
    .filter(Boolean)
    .join("\n\n")

  if (!canUseTools) return { system, tools: undefined }

  // Los artefactos van primero, para que el tope de herramientas no los deje fuera.
  const agent = work
    ? workTools({
        ...work,
        mode: autoApprove ? "auto" : "manual",
        allowed
      })
    : {}
  // En voz, menos herramientas: elige más rápido y se equivoca menos.
  const voiceAgent = voice && desktop
  const agentTools = voiceAgent
    ? Object.fromEntries(
        Object.entries(agent).filter(([name]) => !VOICE_HIDDEN.has(name))
      )
    : agent
  const all: ToolSet = {
    ...(voice ? {} : artifactTool()),
    ...agentTools,
    ...(desktop || work
      ? desktopTools({ withoutOverlap: Boolean(work) && !voiceAgent })
      : {}),
    ...webTools(),
    ...skillTools(skills.available),
    ...(projectId ? projectTools(projectId, credentials, allowed) : {}),
    ...mcp
  }
  const usable = Object.fromEntries(
    Object.entries(all)
      .map(([name, tool]): [string, typeof tool] => [
        name,
        // Las del agente deciden solas (lo peligroso pregunta también en Auto).
        autoApprove && !isWorkTool(name)
          ? { ...tool, needsApproval: false }
          : tool
      ])
      .filter(([, tool]) => !voice || desktop || !tool.needsApproval)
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
