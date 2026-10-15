import { type Profile, SUBAGENTS } from "../profiles/profiles"
import subagentFooter from "../prompt/text/custom-agent.md"
import { type DefinitionSource, readDefinitions, text } from "./definitions"

/*
 * Agentes propios (`.mayo/agents/<nombre>.md`): subagentes que el agente
 * principal llama con `task`, como explorar o investigar.
 *
 *   ---
 *   description: Revisa un cambio buscando errores   (cuándo usarlo)
 *   tools: [fs_read, fs_grep, fs_find, "sh_*"]        (opcional; "!x" quita)
 *   model: openai:gpt-5.1                             (opcional)
 *   steps: 40                                         (opcional)
 *   ---
 *   Eres un revisor de código…                        (su prompt)
 */

export interface CustomAgent {
  name: string
  description: string
  prompt: string
  /** Herramientas que ve (patrones con `*`; `!` delante quita). Sin ella, todas. */
  tools?: string[]
  /** "proveedor:modelo"; sin él, el de los subagentes. */
  model?: string
  steps?: number
  source: DefinitionSource
  file: string
}

export function listCustomAgents(
  dataDir: string,
  workspace: string | null
): CustomAgent[] {
  return readDefinitions("agents", dataDir, workspace).flatMap(
    ({ name, source, file, front, body }) => {
      // Los de May-O no se reemplazan (el modelo ya sabe qué hacen).
      if ((SUBAGENTS as readonly string[]).includes(name) || !body) return []
      const tools = Array.isArray(front.tools)
        ? front.tools.filter((item): item is string => typeof item === "string")
        : typeof front.tools === "string"
          ? front.tools.split(/[,\s]+/).filter(Boolean)
          : undefined
      const steps = Number(front.steps)
      return [
        {
          name,
          description: text(front.description) ?? "Agente propio.",
          prompt: body,
          tools,
          model: text(front.model, 120),
          steps: Number.isInteger(steps) && steps > 0 ? steps : undefined,
          source,
          file
        }
      ]
    }
  )
}

/** El perfil con el que corre un agente propio como subagente. */
export function customProfile(agent: CustomAgent): Profile {
  const patterns = (agent.tools ?? []).map((item) => item.trim())
  const include = patterns.filter((item) => !item.startsWith("!"))
  const exclude = patterns
    .filter((item) => item.startsWith("!"))
    .map((item) => item.slice(1))
  return {
    id: `agente:${agent.name}`,
    label: agent.name,
    prompt: `${agent.prompt}\n\n${subagentFooter.trim()}`,
    allows: (tool) =>
      tool === "invalid" ||
      ((include.length === 0 || include.some((item) => glob(item, tool))) &&
        !exclude.some((item) => glob(item, tool))),
    subagent: true
  }
}

function glob(pattern: string, name: string) {
  const regex = pattern
    .split("*")
    .map((piece) => piece.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*")
  return new RegExp(`^${regex}$`, "i").test(name)
}
