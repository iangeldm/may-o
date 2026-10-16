import type { LanguageModelV4 } from "@ai-sdk/provider"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  type AgentHost,
  type AgentStore,
  type PermissionRule,
  detectPlatform,
  rulesFromConfig
} from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import { type CliConfig, globalInstructionsFile, safeMode } from "./config"
import {
  type ModelResolver,
  type ResolvedModel,
  resolveImageModel,
  resolveModel
} from "./models"
import { localRules } from "./session"

/*
 * El AgentHost de la terminal: lo que `mayo` le da al motor. Sin
 * herramientas propias (las del motor bastan: archivos, terminal, sistema,
 * memoria, skills, subagentes); las reglas son las tuyas ("Sí, siempre") más
 * las del proyecto (mayo.config.json).
 */

const HEADLESS_NOTE =
  "Corres con `mayo -p`: nadie puede aprobar ni responder preguntas. Lo que pediría permiso se niega; busca otra forma o di qué faltó. Responde en texto plano, breve."

/** Lo que el servidor cambia para una persona que no es la dueña. */
export interface HostLimits {
  /** Su carpeta: fuera de ella nada (AgentHost.jail). */
  jail?: string
  /** Herramientas que no ve (sys_*, y sh_* si no hay sandbox). */
  hiddenTools?: string[]
  /** Dónde corren sus sh_* (el contenedor de Docker de las invitadas). */
  shell?: AgentHost["shell"]
  surface?: AgentHost["surface"]
  extraPrompt?: string[]
}

export async function createCliHost(input: {
  resolved: ResolvedModel
  config: CliConfig
  folder: string
  store: AgentStore
  /** `false` en `mayo -p`: no hay quien apruebe. */
  interactive: boolean
  emit?: (event: AgentEvent) => void
  /** Para los modelos auxiliar, de subagentes y de respaldo. */
  resolve?: ModelResolver
  limits?: HostLimits
}): Promise<AgentHost> {
  const { resolved, config } = input
  const resolve: ModelResolver = input.resolve ?? ((id) => resolveModel(id))
  const limits = input.limits ?? {}
  // La cadena de respaldo (el viejo `fallbackModel` va primero), sin el principal.
  const fallbackIds = [
    ...new Set([
      ...(config.fallbackModel ? [config.fallbackModel] : []),
      ...(config.fallbackModels ?? [])
    ])
  ].filter((id) => id !== resolved.id)
  const [aux, subagent, fallbacks, vision, images] = await Promise.all([
    optionalModel(resolve, config.auxModel),
    optionalModel(resolve, config.subagentModel),
    Promise.all(fallbackIds.map((id) => optionalModel(resolve, id))),
    optionalModel(resolve, config.visionModel),
    // Con la clave de la dueña del equipo: nunca para quien entra a `mayo serve`.
    limits.jail ? null : resolveImageModel(config.imageModel)
  ])
  const globalFile = globalInstructionsFile()
  // --safe-mode: sin instrucciones globales, formateo, LSP ni GitHub.
  const safe = safeMode()
  return {
    surface: limits.surface ?? "tui",
    platform: detectPlatform(),
    workspace: input.folder,
    jail: limits.jail,
    shell: limits.shell,
    dataDir: input.store.dataDir,
    // Las instrucciones globales son de la dueña del equipo, no de quien entra al servidor.
    globalInstructions:
      !limits.jail && !safe && existsSync(globalFile) ? globalFile : null,
    interactive: input.interactive,
    model: resolved.model,
    modelId: resolved.id,
    fallbackModels: fallbacks.some(Boolean)
      ? fallbacks.filter((item) => item !== null)
      : undefined,
    auxModel: () => aux?.model ?? resolved.model,
    subagentModel: subagent ?? undefined,
    visionModel: () => vision?.model ?? resolved.model,
    imageModel: images ?? undefined,
    // El `model:` de un agente propio (.mayo/agents/).
    resolveModel: (id) => optionalModel(resolve, id),
    maxSteps: config.maxSteps,
    extraTools: {},
    hiddenTools: limits.hiddenTools ?? [],
    extraPrompt: {
      stable: [
        ...(input.interactive ? [] : [HEADLESS_NOTE]),
        ...(limits.extraPrompt ?? [])
      ],
      volatile: []
    },
    rules: [...localRules(input.store), ...projectRules(input.folder)],
    smartReview: config.smartReview === true && !safe,
    format: config.format !== false && !safe,
    lsp: config.lsp !== false && !safe,
    github: config.github !== false && !safe,
    emit: input.emit ?? (() => {})
  }
}

/** Un modelo de la configuración, si su clave sigue sirviendo. */
async function optionalModel(
  resolve: ModelResolver,
  id: string | undefined
): Promise<{ model: LanguageModelV4; id: string } | null> {
  if (!id) return null
  const resolved = await resolve(id).catch(() => null)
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
