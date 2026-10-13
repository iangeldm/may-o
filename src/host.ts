import type { LanguageModelV4 } from "@ai-sdk/provider"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  type AgentHost,
  type PermissionRule,
  detectPlatform,
  rulesFromConfig
} from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import { type CliConfig, dataDir, globalInstructionsFile } from "./config"
import { type ResolvedModel, resolveModel } from "./models"
import { cliStore, localRules } from "./session"

/*
 * El AgentHost de la terminal: lo que `mayo` le da al motor. Sin
 * herramientas propias (las del motor bastan: archivos, terminal, sistema,
 * memoria, skills, subagentes); las reglas son las tuyas ("Sí, siempre") más
 * las del proyecto (mayo.config.json).
 */

const HEADLESS_NOTE =
  "Corres con `mayo -p`: nadie puede aprobar ni responder preguntas. Lo que pediría permiso se niega; busca otra forma o di qué faltó. Responde en texto plano, breve."

export async function createCliHost(input: {
  resolved: ResolvedModel
  config: CliConfig
  folder: string
  /** `false` en `mayo -p`: no hay quien apruebe. */
  interactive: boolean
  emit?: (event: AgentEvent) => void
}): Promise<AgentHost> {
  const { resolved, config } = input
  const [aux, subagent, fallback] = await Promise.all([
    optionalModel(config.auxModel),
    optionalModel(config.subagentModel),
    config.fallbackModel && config.fallbackModel !== resolved.id
      ? optionalModel(config.fallbackModel)
      : null
  ])
  const globalFile = globalInstructionsFile()
  return {
    surface: "tui",
    platform: detectPlatform(),
    workspace: input.folder,
    dataDir: dataDir(),
    globalInstructions: existsSync(globalFile) ? globalFile : null,
    interactive: input.interactive,
    model: resolved.model,
    modelId: resolved.id,
    fallbackModels: fallback ? [fallback] : undefined,
    auxModel: () => aux?.model ?? resolved.model,
    subagentModel: subagent ?? undefined,
    maxSteps: config.maxSteps,
    extraTools: {},
    hiddenTools: [],
    extraPrompt: {
      stable: input.interactive ? [] : [HEADLESS_NOTE],
      volatile: []
    },
    rules: [...localRules(cliStore()), ...projectRules(input.folder)],
    smartReview: config.smartReview === true,
    emit: input.emit ?? (() => {})
  }
}

/** Un modelo de la configuración, si su clave sigue sirviendo. */
async function optionalModel(
  id: string | undefined
): Promise<{ model: LanguageModelV4; id: string } | null> {
  if (!id) return null
  const resolved = await resolveModel(id).catch(() => null)
  return resolved && !("error" in resolved)
    ? { model: resolved.model, id }
    : null
}

/** `permission` de <carpeta>/mayo.config.json (o .mayo/config.json). */
export function projectRules(folder: string): PermissionRule[] {
  for (const name of ["mayo.config.json", ".mayo/config.json"]) {
    const file = path.join(folder, name)
    if (!existsSync(file)) continue
    try {
      const config = JSON.parse(readFileSync(file, "utf8")) as {
        permission?: unknown
      }
      return rulesFromConfig(config.permission)
    } catch {
      return []
    }
  }
  return []
}
