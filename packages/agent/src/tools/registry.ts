import { type Tool, type ToolSet, tool } from "ai"
import { z } from "zod"
import { AGENT_CONFIG } from "../config"
import { ToolError } from "../errors"
import { isHidden } from "../permissions/rules"
import { createReviewer } from "../permissions/smart-review"
import { PROFILES, SUBAGENT_BLOCKED } from "../profiles/profiles"
import type { AgentRuntime } from "../runtime"
import { invalidTool } from "../session/repair"
import {
  OUTWARD,
  PERSISTENT,
  defaultModelOutput,
  isExternalOutput,
  isExternalTool,
  markExternal,
  outwardName
} from "./external"
import { hasGh } from "./github/gh"
import { jobTools } from "./job-tools"
import { memoryTools } from "./memory-tools"
import { planTools } from "./plan-tools"
import { taskTool } from "./task-tool"
import { fitOutput, spillDir } from "./truncate"
import { workTools } from "./work-tools"

/*
 * Todas las herramientas de un turno, con las envolturas comunes:
 *
 *   - guardas: doom loop (pregunta), resultado repetido (aviso corto)
 *   - salida grande → guardada en disco con vista (truncate.ts)
 *   - contenido de afuera → <contenido_externo> y turno contaminado
 *   - sin persona presente: lo que preguntaría se niega
 *   - una herramienta con regla "*": "deny" ni se le muestra al modelo
 *
 * Se arma el conjunto entero (también lo que el perfil no ve) y el bucle
 * elige `activeTools` por paso: así plan → código cambia sin rearmar nada.
 */

// Herramientas propias que a veces traen contenido de afuera (marcan `externo`).
const MAY_BE_EXTERNAL = new Set(["fs_read", "vision_analyze"])

export function buildTools(runtime: AgentRuntime): ToolSet {
  const { host } = runtime
  const main = runtime.depth === 0
  const raw: ToolSet = {
    ...workTools({
      workspace: host.workspace,
      jail: host.jail
        ? { root: host.jail, also: [spillDir(host.dataDir)] }
        : undefined,
      mode: runtime.mode,
      allowed: runtime.allowed,
      checkpoint: runtime.checkpoint,
      tracker: runtime.tracker,
      review: host.smartReview ? createReviewer(host.auxModel) : undefined,
      shell: host.shell,
      format:
        host.format !== false &&
        !host.jail &&
        (host.shell?.kind ?? "local") === "local",
      // Igual que el formato: corre programas del proyecto en este equipo.
      lsp:
        host.lsp !== false &&
        !host.jail &&
        (host.shell?.kind ?? "local") === "local",
      // Con la sesión de gh de quien corre May-O: nunca para un invitado.
      github: host.github !== false && !host.jail && hasGh(),
      vision: host.visionModel,
      images: host.imageModel,
      gate: {
        rules: host.rules,
        interactive: host.interactive,
        tainted: () => runtime.tainted.value
      },
      record: (kind, detail, undoable) =>
        runtime.store.addEvent({
          threadId: runtime.threadId,
          turnId: runtime.turnId,
          kind,
          detail,
          undoable
        })
    }),
    ...(main && planTools(runtime)),
    ...(main && memoryTools(runtime)),
    ...(main && taskTool(runtime)),
    ...(main && host.interactive && jobTools(runtime)),
    ...bridgeConnectors(host.extraTools),
    ...invalidTool()
  }

  const deniedCalls = new Map<string, string>()
  const editToolsOff = new Set(
    usesApplyPatch(host.modelId)
      ? ["fs_edit", "fs_multi_edit", "fs_write"]
      : ["apply_patch"]
  )
  return Object.fromEntries(
    Object.entries(raw)
      .filter(([name]) => !isHidden(name, host.rules))
      .filter(([name]) => !host.hiddenTools.includes(name))
      .filter(([name]) => !editToolsOff.has(name))
      .filter(([name]) => main || !SUBAGENT_BLOCKED.has(name))
      .map(([name, item]) => [name, wrap(name, item, runtime, deniedCalls)])
  )
}

/**
 * GPT-5 y Codex están entrenados para editar con `apply_patch` (como en
 * OpenCode): ven esa en vez de fs_edit / fs_multi_edit / fs_write. GPT-4 y
 * gpt-oss siguen con las de siempre.
 */
export function usesApplyPatch(modelId: string): boolean {
  const id = modelId.toLowerCase()
  if (id.includes("codex")) return true
  return id.includes("gpt-") && !id.includes("gpt-4") && !id.includes("oss")
}

/** Las herramientas que ve el perfil activo en este paso. */
export function activeToolNames(tools: ToolSet, runtime: AgentRuntime) {
  const profile = runtime.profile.custom ?? PROFILES[runtime.profile.current]
  return Object.keys(tools).filter(
    (name) =>
      profile.allows(name) &&
      // Salir del modo plan solo tiene sentido en el modo plan.
      (name !== "plan_exit" || runtime.profile.current === "plan")
  )
}

function wrap(
  name: string,
  original: Tool,
  runtime: AgentRuntime,
  deniedCalls: Map<string, string>
): Tool {
  const { host, guards } = runtime
  const external = isExternalTool(name)
  const execute = original.execute

  return {
    ...original,
    needsApproval: async (input, options) => {
      const repeats = guards.noteCall(name, input)
      let ask =
        typeof original.needsApproval === "function"
          ? await original.needsApproval(input, options)
          : Boolean(original.needsApproval)
      const doom = guards.isDoomLoop(repeats)
      if (!ask && doom) ask = true
      if (
        !ask &&
        runtime.tainted.value &&
        (OUTWARD.test(outwardName(name, input)) || PERSISTENT.test(name))
      ) {
        ask = true
      }
      if (ask && !host.interactive) {
        // Nadie puede responder: la llamada se niega al ejecutarse.
        deniedCalls.set(
          options.toolCallId,
          doom
            ? "Estás repitiendo la misma llamada sin avanzar. Cambia de enfoque."
            : "Esto necesita el permiso de la persona y no hay nadie presente. Busca otra forma o deja anotado qué falta."
        )
        return false
      }
      return ask
    },
    ...(execute && {
      execute: async (input: unknown, options) => {
        const denied = deniedCalls.get(options.toolCallId)
        if (denied) throw new ToolError(denied)
        const output = await execute(input as never, options)
        if (external || isExternalOutput(output)) runtime.tainted.value = true
        return fitOutput(guards.dedupeResult(name, output), {
          dataDir: host.dataDir,
          budget: runtime.budget
        })
      }
    }),
    ...((external || MAY_BE_EXTERNAL.has(name)) && {
      toModelOutput: async (
        options: Parameters<NonNullable<Tool["toModelOutput"]>>[0]
      ) => {
        const own = original.toModelOutput
          ? await original.toModelOutput(options)
          : defaultModelOutput(options.output)
        return external || isExternalOutput(options.output)
          ? markExternal(name, own)
          : own
      }
    })
  } as Tool
}

/*
 * Muchas herramientas de conectores confunden al modelo y no caben: pasadas
 * de `bridgeConnectorsAbove`, se buscan con tool_search, se leen con
 * tool_describe y se llaman con tool_call (idea de hermes, tool_search.py).
 * Las propias nunca se esconden.
 */
function bridgeConnectors(extra: ToolSet): ToolSet {
  const connectors = Object.entries(extra).filter(([name]) =>
    name.includes("__")
  )
  if (connectors.length <= AGENT_CONFIG.bridgeConnectorsAbove) return extra
  const own = Object.fromEntries(
    Object.entries(extra).filter(([name]) => !name.includes("__"))
  )
  const catalog = new Map(connectors)
  const find = (name: string) => {
    const found = catalog.get(name)
    if (!found) {
      throw new ToolError(
        `No hay una herramienta «${name}». Búscala con tool_search.`
      )
    }
    return found
  }

  return {
    ...own,
    tool_search: tool({
      description: `Busca entre las ${connectors.length} herramientas de los conectores (correo, calendario, documentos…) por palabras. Devuelve nombres y descripciones; luego usa tool_describe y tool_call.`,
      inputSchema: z.object({ query: z.string().min(1).max(200) }),
      execute: async ({ query }) => {
        const words = query.toLowerCase().split(/\s+/).filter(Boolean)
        const scored = connectors
          .map(([name, item]) => {
            const about = describe(item)
            const text = `${name} ${about}`.toLowerCase()
            return {
              name,
              description: about.slice(0, 200),
              score: words.filter((word) => text.includes(word)).length
            }
          })
          .filter((item) => item.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, 12)
        return {
          herramientas: scored.map(({ name, description }) => ({
            name,
            description
          }))
        }
      }
    }),
    tool_describe: tool({
      description: "El esquema completo de una herramienta de conector.",
      inputSchema: z.object({ name: z.string() }),
      execute: async ({ name }) => {
        const found = find(name)
        const schema = found.inputSchema as { jsonSchema?: unknown }
        return {
          name,
          description: describe(found),
          inputSchema: schema?.jsonSchema ?? "(ver descripción)"
        }
      }
    }),
    tool_call: tool({
      description:
        "Llama a una herramienta de conector por su nombre con sus argumentos (revisa antes su esquema con tool_describe).",
      inputSchema: z.object({
        name: z.string(),
        args: z.record(z.string(), z.unknown()).default({})
      }),
      needsApproval: async ({ name, args }, options) => {
        const found = catalog.get(name)
        if (!found) return false
        return typeof found.needsApproval === "function"
          ? found.needsApproval(args, options)
          : Boolean(found.needsApproval)
      },
      execute: async ({ name, args }, options) => {
        const found = find(name)
        if (!found.execute)
          throw new ToolError(`«${name}» no se puede llamar aquí.`)
        return found.execute(args as never, options)
      }
    })
  }
}

/** La descripción de una herramienta como texto (puede venir como función). */
function describe(item: Tool): string {
  return typeof item.description === "string" ? item.description : ""
}
