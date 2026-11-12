import {
  type Skill,
  listLocalSkills,
  mergeSkills,
  skillsIndexPrompt
} from "@may-o/agent"
import type { ToolSet } from "ai"
import "server-only"
import { DESKTOP_PROMPT, desktopTools } from "@/features/assistant/server"
import { buildSkillsPrompt, loadChatSkills } from "@/features/skills/server"
import {
  loadAllowedTools,
  loadMcpTools,
  webTools
} from "@/features/tools/server"
import { VOICE_PROMPT } from "@/features/voice/server"
import type { Profile } from "@/types/profile"
import { artifactPrompt, artifactTool } from "./artifact-tool"
import { personPrompt } from "./system-prompt"

// Lo del agente que no sirve al hablar (servidores, editar código, grep).
const VOICE_HIDDEN = [
  "fs_edit",
  "fs_multi_edit",
  "apply_patch",
  "lsp",
  "fs_grep",
  "fs_find",
  "sh_start",
  "sh_read",
  "sh_stop",
  "sys_info",
  "task",
  "todo"
]

/** Todo lo que la cara de escritorio le da al motor del agente en un turno. */
interface AgentFaceInput {
  profile: Profile
  skillId: string | null
  /** Viene del modo voz: respuesta corta y en texto plano. */
  voice: boolean
  /**
   * Viene del asistente de voz del escritorio: herramientas del computador
   * (pc_*, browser_*), que corren en la ventana (no en trabajos programados).
   */
  desktop: boolean
  /** Las herramientas del computador que Electron ejecuta (no en trabajos programados). */
  clientTools: boolean
  /** Carpeta de trabajo y datos locales (para las skills locales). */
  workspace: string | null
  dataDir: string
  /** Modo de permisos "auto": las de conectores y del PC no preguntan. */
  autoApprove: boolean
}

export interface AgentFace {
  /** Prompt estable de esta cara (artefactos, voz, escritorio). */
  stable: string[]
  /** Prompt volátil (skills, la persona, la skill pedida con "/"). */
  volatile: string[]
  /** Herramientas de esta cara (las del PC y la web, artefactos y conectores). */
  extraTools: ToolSet
  /** Skills de la cuenta (May-O Server), para load_skill. */
  accountSkills: Skill[]
  /** Herramientas con "Sí, siempre" (de la cuenta). */
  allowed: Set<string>
  /** Las que esta cara esconde (en voz, las de programar). */
  hidden: string[]
}

/**
 * Lo que Work y la voz suman al motor (@may-o/agent): las instrucciones y
 * herramientas que dependen del escritorio. Skills, permisos y conectores
 * remotos llegan de May-O Server.
 */
export async function buildAgentFace({
  profile,
  skillId,
  voice,
  desktop,
  clientTools,
  workspace,
  dataDir,
  autoApprove
}: AgentFaceInput): Promise<AgentFace> {
  const allowed = await loadAllowedTools()
  const [skills, mcp] = await Promise.all([
    loadChatSkills(skillId),
    loadMcpTools(allowed)
  ])
  const fromAccount = skills.forced
    ? [
        ...skills.available.filter(
          (skill) => skill.name !== skills.forced?.name
        ),
        skills.forced
      ]
    : skills.available
  const accountSkills: Skill[] = fromAccount.map((skill) => ({
    name: skill.name,
    description: skill.description,
    body: skill.instructions,
    source: "account",
    files: (skill.files ?? []).map((file) => file.path),
    contents: Object.fromEntries(
      (skill.files ?? []).map((file) => [file.path, file.content])
    )
  }))
  const forced = skills.forced ? buildSkillsPrompt([], skills.forced, true) : ""

  const pcTools = clientTools
    ? desktopTools({ withoutOverlap: !(voice && desktop), autoApprove })
    : {}
  const faceTools: ToolSet = {
    ...(voice ? {} : artifactTool()),
    ...webTools(),
    ...mcp
  }
  /*
   * En Auto, lo de esta cara no pregunta (las del motor deciden solas). Las del
   * computador lo resuelven en `desktopTools`: apagar, vaciar la papelera,
   * cerrar ventanas, pagar o entrar en el Chrome de la persona preguntan igual.
   */
  const extraTools: ToolSet = {
    ...(autoApprove
      ? Object.fromEntries(
          Object.entries(faceTools).map(([name, tool]) => [
            name,
            { ...tool, needsApproval: false }
          ])
        )
      : faceTools),
    ...pcTools
  }

  return {
    stable: [
      !voice && artifactPrompt(true),
      voice && VOICE_PROMPT,
      desktop && DESKTOP_PROMPT
    ].filter((item): item is string => Boolean(item)),
    volatile: [
      skillsIndexPrompt(
        mergeSkills([...accountSkills, ...listLocalSkills(dataDir, workspace)])
      ),
      personPrompt(profile),
      forced
    ].filter(Boolean),
    extraTools,
    accountSkills,
    allowed,
    hidden: voice && desktop ? VOICE_HIDDEN : []
  }
}
