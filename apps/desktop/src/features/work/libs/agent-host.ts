import type { LanguageModelV4 } from "@ai-sdk/provider"
import {
  type AgentHost,
  type PermissionRule,
  type Skill,
  detectPlatform,
  rulesFromConfig
} from "@may-o/agent"
import type { AgentEvent } from "@may-o/agent/protocol"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import { buildAgentFace } from "@/features/chat/server"
import { modelsDevInfo } from "@/libs/ai/server/local-catalog"
import {
  type ResolvedModel,
  resolveImageModel,
  resolveWorkModel
} from "@/libs/ai/server/work-model"
import type { Profile } from "@/types/profile"
import {
  globalInstructionsFile,
  readDesktopSettings,
  workStore
} from "./local-store"

/*
 * El AgentHost del escritorio: lo que Work, la voz y los trabajos programados
 * le dan al motor (@may-o/agent). El modelo va directo si es local o hay clave
 * propia en el equipo; si no, por May-O Server (la clave no sale de allí).
 * Las herramientas corren en este equipo.
 */

interface WorkHostInput {
  userId: string
  profile: Profile
  /** "proveedor:modelo" y cómo se llama (`resolveWorkModel`). */
  model: string
  resolved: ResolvedModel
  folder: string | null
  surface: AgentHost["surface"]
  /** Viene del asistente de voz del escritorio. */
  desktop: boolean
  skillId: string | null
  autoApprove: boolean
  emit?: (event: AgentEvent) => void
}

export interface WorkHost {
  host: AgentHost
  accountSkills: Skill[]
  allowed: Set<string>
}

export async function createWorkHost(input: WorkHostInput): Promise<WorkHost> {
  const store = workStore(input.userId)
  const dataDir = store.dataDir
  const voice = input.surface === "voice"
  const headless = input.surface === "headless"
  const [settings, face] = await Promise.all([
    readDesktopSettings(),
    buildAgentFace({
      profile: input.profile,
      skillId: input.skillId,
      voice,
      desktop: input.desktop,
      // pc_* y browser_* los corre la ventana: un trabajo programado no tiene.
      clientTools: !headless,
      workspace: input.folder,
      dataDir,
      autoApprove: input.autoApprove
    })
  ])

  const model = input.resolved.model
  const [auxModel, subagentModel, fallback, info, visionModel, imageModel] =
    await Promise.all([
      resolveAuxModel(settings.auxModel, model),
      resolveModel(settings.subagentModel),
      settings.fallbackModel && settings.fallbackModel !== input.model
        ? resolveModel(settings.fallbackModel)
        : null,
      // El contexto de un modelo de clave propia lo sabe models.dev.
      input.resolved.direct ? modelsDevInfo(input.model) : null,
      // Sin uno elegido, mira las imágenes el de la conversación.
      resolveAuxModel(settings.visionModel, model),
      resolveImageModel(settings.imageModel)
    ])
  const globalFile = globalInstructionsFile()

  return {
    host: {
      surface: input.surface,
      platform: detectPlatform(),
      workspace: input.folder,
      dataDir,
      globalInstructions: existsSync(globalFile) ? globalFile : null,
      interactive: !headless,
      model,
      modelId: input.model,
      contextWindow: info?.contextLength || undefined,
      fallbackModels: fallback ? [fallback] : undefined,
      auxModel: () => auxModel,
      subagentModel: subagentModel ?? undefined,
      visionModel: () => visionModel,
      imageModel: imageModel ?? undefined,
      // El `model:` de un agente propio (.mayo/agents/).
      resolveModel,
      maxSteps:
        typeof settings.maxSteps === "number" ? settings.maxSteps : undefined,
      extraTools: face.extraTools,
      hiddenTools: face.hidden,
      extraPrompt: { stable: face.stable, volatile: face.volatile },
      rules: [...localRules(input.userId), ...projectRules(input.folder)],
      smartReview: settings.smartReview === true,
      format: settings.format !== false,
      lsp: settings.lsp !== false,
      github: settings.github !== false,
      emit: input.emit ?? (() => {})
    },
    accountSkills: face.accountSkills,
    allowed: face.allowed
  }
}

/** Las reglas que guardó la persona ("Sí, siempre" de Work y Configuración). */
export function localRules(userId: string): PermissionRule[] {
  try {
    return JSON.parse(
      workStore(userId).meta("permissionRules") ?? "[]"
    ) as PermissionRule[]
  } catch {
    return []
  }
}

/** Agrega una regla local al final (gana sobre las anteriores). */
export function addLocalRule(userId: string, rule: PermissionRule) {
  const rules = localRules(userId).filter(
    (item) =>
      !(item.permission === rule.permission && item.pattern === rule.pattern)
  )
  workStore(userId).setMeta(
    "permissionRules",
    JSON.stringify([...rules, rule].slice(-200))
  )
}

/** `permission` de <carpeta>/mayo.config.json (o .mayo/config.json). */
function projectRules(folder: string | null): PermissionRule[] {
  if (!folder) return []
  for (const name of ["mayo.config.json", ".mayo/config.json"]) {
    const file = path.join(/*turbopackIgnore: true*/ folder, name)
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

async function resolveAuxModel(
  id: string | undefined,
  fallback: LanguageModelV4
): Promise<LanguageModelV4> {
  return (await resolveModel(id))?.model ?? fallback
}

/** Un modelo elegido en Configuración, si su clave sigue sirviendo. */
async function resolveModel(
  id: string | undefined
): Promise<{ model: LanguageModelV4; id: string } | null> {
  if (!id) return null
  const resolved = await resolveWorkModel(id)
  if ("error" in resolved) return null
  return { model: resolved.model, id }
}
