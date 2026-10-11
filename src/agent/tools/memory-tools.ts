import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { ToolError } from "../errors"
import { applyMemoryOps } from "../memory/memory-store"
import type { AgentRuntime } from "../runtime"
import { messageText } from "../session/store"
import {
  archiveSkill,
  listLocalSkills,
  markUsed,
  saveSkill
} from "../skills/local-skills"

/*
 * Lo que el agente aprende y recuerda: la memoria local (MEMORY.md /
 * USER.md), buscar en conversaciones pasadas, cargar skills y corregirlas o
 * crearlas.
 */

export function memoryTools(runtime: AgentRuntime): ToolSet {
  const { host, store } = runtime
  const skills = () => [
    ...runtime.accountSkills,
    ...listLocalSkills(host.dataDir, host.workspace)
  ]

  return {
    memory: tool({
      description:
        'Guarda, corrige o borra hechos que valgan para TODAS las sesiones futuras, en lote. MEMORY = el entorno ("El proyecto Tienda usa pnpm"); USER = la persona ("Prefiere respuestas cortas"). Escribe hechos declarativos, no órdenes. NO guardes progreso de tareas, registros ni TODOs; los procedimientos van a skills. Si no cabe, borra o resume lo viejo en el mismo lote.',
      inputSchema: z.object({
        ops: z
          .array(
            z.discriminatedUnion("op", [
              z.object({
                op: z.literal("add"),
                file: z.enum(["MEMORY", "USER"]),
                text: z.string().min(1).max(400)
              }),
              z.object({
                op: z.literal("replace"),
                file: z.enum(["MEMORY", "USER"]),
                old: z.string().min(1).max(400),
                text: z.string().min(1).max(400)
              }),
              z.object({
                op: z.literal("remove"),
                file: z.enum(["MEMORY", "USER"]),
                old: z.string().min(1).max(400)
              })
            ])
          )
          .min(1)
          .max(20)
      }),
      execute: async ({ ops }) => ({
        ok: true,
        uso: applyMemoryOps(host.dataDir, ops),
        nota: "Guardado. Entra al prompt desde la próxima conversación."
      })
    }),
    session_search: tool({
      description:
        "Busca en las conversaciones pasadas de esta persona en este equipo («¿qué decidimos sobre el logo?»). `buscar` por texto; `alrededor` muestra los mensajes cerca de uno; `leer` abre una conversación.",
      inputSchema: z.object({
        mode: z.enum(["buscar", "alrededor", "leer"]).default("buscar"),
        query: z.string().max(200).optional(),
        threadId: z.string().max(64).optional(),
        messageId: z.string().max(100).optional()
      }),
      execute: async ({ mode, query, threadId, messageId }) => {
        if (mode === "buscar") {
          if (!query) throw new ToolError("Falta `query`.")
          return { resultados: store.search(query, 12) }
        }
        if (!threadId) throw new ToolError("Falta `threadId`.")
        const messages =
          mode === "alrededor" && messageId
            ? store.around(threadId, messageId, 4)
            : store.messages(threadId).slice(-30)
        return {
          conversacion: store.thread(threadId)?.title ?? threadId,
          mensajes: messages.map((message) => ({
            id: message.id,
            rol: message.role,
            texto: messageText(message).slice(0, 2000)
          }))
        }
      }
    }),
    ...(skills().length > 0 && {
      load_skill: tool({
        description:
          "Carga las instrucciones completas de una de tus skills por su nombre. Úsala antes de responder si una skill sirve, aunque sea en parte.",
        inputSchema: z.object({
          name: z.string().describe("Nombre exacto de la skill")
        }),
        execute: async ({ name }) => {
          const wanted = name.trim().toLowerCase()
          const skill = skills().find(
            (item) => item.name.toLowerCase() === wanted
          )
          if (!skill) {
            return {
              error: `No hay una skill llamada "${name}". Las disponibles: ${skills()
                .map((item) => item.name)
                .join(", ")}`
            }
          }
          if (skill.source === "personal") markUsed(host.dataDir, skill.name)
          return {
            name: skill.name,
            fuente: skill.source,
            instructions: skill.body
          }
        }
      })
    }),
    skill_manage: tool({
      description:
        "Crea, corrige o archiva tus skills personales (procedimientos que funcionaron y quieres repetir). Antes de corregir una, cárgala con load_skill. Prefiere corregir una existente a crear otra parecida. `description` en una línea corta.",
      inputSchema: z.object({
        action: z.enum(["create", "patch", "remove"]),
        name: z.string().min(2).max(60),
        description: z.string().max(120).optional(),
        body: z.string().max(20_000).optional()
      }),
      // La primera vez que el agente crea o cambia una skill, la persona lo ve.
      needsApproval: () => host.interactive,
      execute: async ({ action, name, description, body }) => {
        if (action === "remove") return archiveSkill(host.dataDir, name)
        const existing = listLocalSkills(host.dataDir, host.workspace).find(
          (skill) => skill.name.toLowerCase() === name.toLowerCase()
        )
        if (action === "patch" && !existing) {
          throw new ToolError(`No hay una skill «${name}» para corregir.`)
        }
        if (!body && !existing) throw new ToolError("Falta `body`.")
        return saveSkill(host.dataDir, {
          name,
          description: description ?? existing?.description ?? "",
          body: body ?? existing?.body ?? "",
          byAgent: true
        })
      }
    })
  }
}
