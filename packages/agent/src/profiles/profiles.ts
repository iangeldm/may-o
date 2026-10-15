import { AGENT_CONFIG } from "../config"
import asistentePrompt from "../prompt/text/profile-asistente.md"
import codigoPrompt from "../prompt/text/profile-codigo.md"
import estudioPrompt from "../prompt/text/profile-estudio.md"
import explorarPrompt from "../prompt/text/profile-explorar.md"
import investigarPrompt from "../prompt/text/profile-investigar.md"
import organizarPrompt from "../prompt/text/profile-organizar.md"
import planPrompt from "../prompt/text/profile-plan.md"

/*
 * Un perfil es solo configuración: su prompt, qué herramientas ve y cuántos
 * pasos tiene. El motor es el mismo para todos (en opencode se llaman
 * "agents"; en hermes, "toolsets").
 */

export type ProfileId =
  | "codigo"
  | "asistente"
  | "estudio"
  | "plan"
  | "explorar"
  | "investigar"
  | "organizar"

export const MAIN_PROFILES = ["codigo", "asistente", "estudio", "plan"] as const
export type MainProfileId = (typeof MAIN_PROFILES)[number]

export const SUBAGENTS = ["explorar", "investigar", "organizar"] as const
export type SubagentId = (typeof SUBAGENTS)[number]

/** Un agente propio (`.mayo/agents/<nombre>.md`) corriendo como subagente. */
export type CustomProfileId = `agente:${string}`

export interface Profile {
  id: ProfileId | CustomProfileId
  /** Cómo se ve en la UI. */
  label: string
  prompt: string
  /** ¿Puede usar esta herramienta? */
  allows: (tool: string) => boolean
  /** Subagente: sin todo, task ni clarify, y devuelve un informe. */
  subagent: boolean
}

const READ = new Set([
  "fs_list",
  "fs_read",
  "fs_find",
  "fs_grep",
  "fs_info",
  "lsp",
  "vision_analyze"
])
const PLAN_TOOLS = new Set(["todo", "clarify", "plan_exit", "task"])
const MEMORY_TOOLS = new Set([
  "memory",
  "session_search",
  "load_skill",
  "read_skill_file",
  "skill_search"
])
// Los subagentes que leen pueden seguir una skill (no crearlas).
const SKILL_READ = new Set(["load_skill", "read_skill_file", "skill_search"])
const WEB = (tool: string) =>
  /^(web_|read_url|browser_(snapshot|navigate|screenshot|console)|github$)/.test(
    tool
  )
// Lo que cambia el equipo o sale de él.
const CHANGES = (tool: string) =>
  /^(fs_(write|edit|multi_edit|mkdir|move|copy|delete)|apply_patch|image_generate|github_publish|sh_|sys_kill|pc_(power|empty_recycle_bin|close_window|type_text|press_keys)|browser_(click|click_point|type|dialog|connect)|skill_manage|job_manage)/.test(
    tool
  )

const all = () => true

export const PROFILES: Record<ProfileId, Profile> = {
  codigo: {
    id: "codigo",
    label: "Código",
    prompt: codigoPrompt,
    allows: all,
    subagent: false
  },
  asistente: {
    id: "asistente",
    label: "Asistente",
    prompt: asistentePrompt,
    allows: all,
    subagent: false
  },
  estudio: {
    id: "estudio",
    label: "Estudio",
    prompt: estudioPrompt,
    // Lee, busca y guarda materiales; no ejecuta comandos ni borra.
    allows: (tool) =>
      !/^(sh_|sys_kill|fs_(delete|move)|pc_power)/.test(tool) &&
      tool !== "plan_exit",
    subagent: false
  },
  plan: {
    id: "plan",
    label: "Plan",
    prompt: planPrompt,
    allows: (tool) =>
      READ.has(tool) ||
      PLAN_TOOLS.has(tool) ||
      MEMORY_TOOLS.has(tool) ||
      WEB(tool) ||
      tool === "artifact" ||
      tool === "invalid" ||
      (!CHANGES(tool) &&
        /^(sys_info|sys_processes|pc_known_folders)$/.test(tool)),
    subagent: false
  },
  explorar: {
    id: "explorar",
    label: "Explorar",
    prompt: explorarPrompt,
    allows: (tool) =>
      READ.has(tool) || SKILL_READ.has(tool) || tool === "invalid",
    subagent: true
  },
  investigar: {
    id: "investigar",
    label: "Investigar",
    prompt: investigarPrompt,
    allows: (tool) =>
      READ.has(tool) || SKILL_READ.has(tool) || WEB(tool) || tool === "invalid",
    subagent: true
  },
  organizar: {
    id: "organizar",
    label: "Organizar",
    prompt: organizarPrompt,
    allows: (tool) =>
      READ.has(tool) ||
      /^fs_(mkdir|move|copy)$/.test(tool) ||
      tool === "pc_known_folders" ||
      tool === "invalid",
    subagent: true
  }
}

/** Herramientas que un subagente nunca tiene (profundidad 1, sin preguntas). */
export const SUBAGENT_BLOCKED = new Set([
  "todo",
  "task",
  "clarify",
  "plan_exit",
  "memory",
  "skill_manage",
  "job_manage"
])

export function isMainProfile(value: unknown): value is MainProfileId {
  return (
    typeof value === "string" &&
    (MAIN_PROFILES as readonly string[]).includes(value)
  )
}

/** Pasos máximos según quién usa el motor (`chosen`: lo elegido en Configuración, solo Work). */
export function maxStepsFor(
  surface: "work" | "voice" | "tui" | "headless" | "server",
  subagent = false,
  chosen?: number
) {
  const steps = AGENT_CONFIG.maxSteps
  if (subagent) return steps.task
  if (surface === "voice") return steps.voice
  if (surface === "headless") return steps.job
  const { min, max } = AGENT_CONFIG.maxStepsRange
  return chosen && Number.isFinite(chosen)
    ? Math.min(Math.max(Math.round(chosen), min), max)
    : steps.work
}
