import type { ToolSet } from "ai"
import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"
import { artifactPrompt, artifactTool } from "@/libs/chat/artifact-tool"
import { limitTools } from "@/libs/chat/limit-tools"
import { buildSystemPrompt } from "@/libs/chat/system-prompt"
import { buildSkillsPrompt } from "@/libs/skills/skill-prompt"
import { skillTools } from "@/libs/skills/skill-tools"
import { webTools } from "@/libs/tools/web-tools"
import { VOICE_PROMPT } from "@/libs/voice/voice-prompt"
import { ToolPermissionModel } from "@/models/tool-permission.model"
import type { Profile } from "@/types/profile"
import { BaseService } from "./base.service"
import { ProjectContextService } from "./project-context.service"
import { SkillService } from "./skill.service"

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

export interface ChatContext {
  system: string
  /** `undefined` si el modelo no usa herramientas o no hay ninguna. */
  tools: ToolSet | undefined
}

/*
 * Las instrucciones y herramientas de una respuesta del chat. Es
 * `buildAssistantContext` de la web sin lo que vive en el equipo de la
 * persona (Work, el computador, la voz del escritorio).
 *
 * Pendiente (v1.1): los conectores MCP (`loadMcpTools`). Necesitan el cliente
 * MCP y el OAuth de `src/libs/mcp`; mientras tanto el chat responde sin ellos.
 */
export class ChatContextService extends BaseService {
  /** Instrucciones: May-O → artefactos (no en voz) → proyecto → skills → voz. */
  async build(input: ChatContextInput): Promise<ChatContext> {
    const { profile, projectId, canUseTools, voice, credentials } = input
    const projects = new ProjectContextService(this.auth)

    const [allowed, project, skills] = await Promise.all([
      canUseTools
        ? this.model(ToolPermissionModel).allowed()
        : Promise.resolve(new Set<string>()),
      projectId
        ? projects.buildPrompt(
            projectId,
            input.chatId,
            input.question,
            credentials
          )
        : Promise.resolve(null),
      new SkillService(this.auth).loadForChat(projectId, input.skillId)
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
      ...skillTools(skills.available),
      ...(projectId ? projects.tools(projectId, credentials, allowed) : {})
    }
    const usable = Object.fromEntries(
      Object.entries(all)
        .map(([name, tool]): [string, typeof tool] => [
          name,
          input.autoApprove ? { ...tool, needsApproval: false } : tool
        ])
        // En voz nadie ve el botón de permiso: sin las que lo piden.
        .filter(([, tool]) => !voice || !tool.needsApproval)
    )
    const { tools } = limitTools(usable, SITE.ai.maxTools)

    return { system, tools }
  }
}
