import type { LanguageModelV4 } from "@ai-sdk/provider"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import "server-only"
import {
  type AgentEvent,
  type AgentHost,
  type PermissionRule,
  type Skill,
  rulesFromConfig
} from "@/agent"
import { buildAgentFace } from "@/features/chat/server"
import { checkModel, remoteLanguageModel } from "@/libs/ai/server/remote-model"
import type { Profile } from "@/types/profile"
import {
  globalInstructionsFile,
  readDesktopSettings,
  workStore
} from "./local-store"

/*
 * El AgentHost del escritorio: lo que Work, la voz y los trabajos programados
 * le dan al motor (src/agent). El modelo pasa por May-O Server (la clave no
 * sale de allí); las herramientas corren en este equipo.
 */

interface WorkHostInput {
  userId: string
  profile: Profile
  /** "proveedor:modelo" y lo que respondió `checkModel`. */
  model: string
  check: { source: string; modelId: string }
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

  const model = remoteLanguageModel(input.model, input.check)
  const [auxModel, subagentModel] = await Promise.all([
    resolveAuxModel(settings.auxModel, model),
    resolveModel(settings.subagentModel)
  ])
  const globalFile = globalInstructionsFile()

  return {
    host: {
      surface: input.surface,
      platform:
        process.platform === "win32"
          ? "windows"
          : process.platform === "darwin"
            ? "macos"
            : "linux",
      workspace: input.folder,
      dataDir,
      globalInstructions: existsSync(globalFile) ? globalFile : null,
      interactive: !headless,
      model,
      modelId: input.model,
      auxModel: () => auxModel,
      subagentModel: subagentModel ?? undefined,
      maxSteps:
        typeof settings.maxSteps === "number" ? settings.maxSteps : undefined,
      extraTools: face.extraTools,
      hiddenTools: face.hidden,
      extraPrompt: { stable: face.stable, volatile: face.volatile },
      rules: [...localRules(input.userId), ...projectRules(input.folder)],
      smartReview: settings.smartReview === true,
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
  const check = await checkModel(id)
  if ("error" in check) return null
  return { model: remoteLanguageModel(id, check), id }
}
