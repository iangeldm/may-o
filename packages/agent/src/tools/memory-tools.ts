import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { AGENT_CONFIG } from "../config"
import { ToolError } from "../errors"
import { applyMemoryOps } from "../memory/memory-store"
import { lintSkill } from "../protocol"
import type { AgentRuntime } from "../runtime"
import { messageText } from "../session/store"
import {
  archiveSkill,
  findSkill,
  listLocalSkills,
  markUsed,
  mergeSkills,
  readSkillFile,
  removeSkillFile,
  saveSkill,
  saveSkillFile,
  searchSkills
} from "../skills/local-skills"

/*
 * Lo que el agente aprende y recuerda: la memoria local (MEMORY.md /
 * USER.md), buscar en conversaciones pasadas, cargar skills (cuerpo y
 * archivos de apoyo) y corregirlas o crearlas.
 */

const LIMITS = AGENT_CONFIG.skills

export function memoryTools(runtime: AgentRuntime): ToolSet {
  const { host, store } = runtime
  const skills = () =>
    mergeSkills([
      ...runtime.accountSkills,
      ...listLocalSkills(host.dataDir, host.workspace)
    ])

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
          "Carga una de tus skills: sus instrucciones completas y la lista de sus archivos de apoyo (guías, plantillas, ejemplos). Úsala antes de responder si una skill sirve, aunque sea en parte, y síguela paso a paso.",
        inputSchema: z.object({
          name: z
            .string()
            .describe("Nombre de la skill, como sale en el índice")
        }),
        execute: async ({ name }) => {
          const all = skills()
          const skill = findSkill(all, name)
          if (!skill) {
            const similar = searchSkills(all, name, 5)
            return {
              error: `No hay una skill llamada "${name}".${similar.length ? ` Parecidas: ${similar.map((item) => item.name).join(", ")}` : " Búscala con skill_search."}`
            }
          }
          markUsed(host.dataDir, skill)
          return {
            name: skill.name,
            fuente: skill.source,
            instructions: skill.body,
            // Del hub: de dónde salió y dónde está (sus scripts se corren con sh_*).
            ...(skill.hub && {
              procedencia: skill.hub.url,
              ...(skill.dir && { carpeta: skill.dir })
            }),
            ...(skill.files.length > 0 && {
              archivos: skill.files,
              nota: "Lee con read_skill_file solo los archivos que el procedimiento pida, en el momento en que los pida."
            })
          }
        }
      }),
      read_skill_file: tool({
        description:
          "Lee un archivo de apoyo de una skill (references/, templates/, examples/ o, en las del hub, scripts/ y assets/) que load_skill listó. Léelo cuando las instrucciones de la skill lo indiquen, no todos de una vez.",
        inputSchema: z.object({
          skill: z.string().describe("Nombre de la skill"),
          path: z
            .string()
            .describe('Ruta del archivo, p. ej. "references/checklist.md"')
        }),
        execute: async ({ skill: name, path }) => {
          const skill = findSkill(skills(), name)
          if (!skill) throw new ToolError(`No hay una skill llamada "${name}".`)
          return readSkillFile(skill, path)
        }
      }),
      skill_search: tool({
        description:
          "Busca entre todas tus skills por tema cuando el índice no muestra una que sirva («facturas», «limpiar disco»). Devuelve nombre, descripción y fuente.",
        inputSchema: z.object({ query: z.string().min(2).max(200) }),
        execute: async ({ query }) => ({
          resultados: searchSkills(skills(), query).map((skill) => ({
            name: skill.name,
            description: skill.description,
            fuente: skill.source,
            archivos: skill.files.length
          }))
        })
      })
    }),
    skill_manage: tool({
      description:
        "Crea, corrige o archiva tus skills personales (procedimientos que funcionaron y quieres repetir) y sus archivos de apoyo. Antes de crear una, carga la skill crear-skill; antes de corregir una, cárgala con load_skill. Prefiere corregir una existente a crear otra parecida. `description` dice qué hace y cuándo usarla, en una línea.",
      inputSchema: z.object({
        action: z.enum([
          "create",
          "patch",
          "remove",
          "write_file",
          "remove_file"
        ]),
        name: z.string().min(2).max(60),
        description: z.string().max(LIMITS.descriptionChars).optional(),
        body: z.string().max(LIMITS.bodyChars).optional(),
        path: z
          .string()
          .max(120)
          .optional()
          .describe(
            'Para write_file y remove_file: "references/…", "templates/…" o "examples/…"'
          ),
        content: z
          .string()
          .max(LIMITS.fileChars)
          .optional()
          .describe("Para write_file: el contenido del archivo")
      }),
      // La primera vez que el agente crea o cambia una skill, la persona lo ve.
      needsApproval: () => host.interactive,
      execute: async ({ action, name, description, body, path, content }) => {
        if (action === "remove") return archiveSkill(host.dataDir, name)
        if (action === "write_file" || action === "remove_file") {
          if (!path) throw new ToolError("Falta `path`.")
          if (action === "remove_file") {
            return removeSkillFile(host.dataDir, name, path)
          }
          if (!content) throw new ToolError("Falta `content`.")
          return saveSkillFile(host.dataDir, name, path, content)
        }
        const existing = findSkill(
          listLocalSkills(host.dataDir, host.workspace).filter(
            (skill) => skill.source === "personal"
          ),
          name
        )
        if (action === "patch" && !existing) {
          throw new ToolError(
            `No hay una skill personal «${name}» para corregir.`
          )
        }
        if (!body && !existing) throw new ToolError("Falta `body`.")
        const next = {
          name,
          description: description ?? existing?.description ?? "",
          body: body ?? existing?.body ?? ""
        }
        const saved = saveSkill(host.dataDir, { ...next, byAgent: true })
        // Avisos de calidad (no bloquean): el modelo puede corregirla ya.
        const avisos = lintSkill({ ...next, files: existing?.files ?? [] })
        return avisos.length ? { ...saved, avisos } : saved
      }
    })
  }
}
