import { type ToolSet, tool } from "ai"
import { existsSync } from "node:fs"
import { stat } from "node:fs/promises"
import "server-only"
import { z } from "zod"
import { ToolError } from "@/libs/ai/server/friendly-error"
import { type WorkAction, needsApproval } from "./approval"
import type { Checkpoint } from "./checkpoints"
import { classifyCommand } from "./command-policy"
import * as files from "./fs-ops"
import {
  listBackground,
  readBackground,
  runCommand,
  startBackground,
  stopBackground
} from "./shell"
import {
  killProcess,
  listProcesses,
  sendToRecycleBin,
  systemInfo
} from "./system"
import { type WorkContext, createWorkContext } from "./work-context"

/*
 * Las herramientas del agente del PC (modo Work y asistente de voz). Corren en
 * el servidor de Next, que en el escritorio es un proceso en la máquina de la
 * persona. Cada una decide si pide permiso según su entrada (approval.ts).
 */

const path = z
  .string()
  .min(1)
  .max(1000)
  .describe(
    "Ruta absoluta, relativa a la carpeta de trabajo, con ~ o el nombre de una carpeta (Escritorio, Documentos, Descargas…)"
  )

interface WorkToolsInput {
  workspace: string | null
  mode: "manual" | "auto"
  allowed: Set<string>
  /** El punto de restauración del turno (Deshacer). */
  checkpoint?: Checkpoint
}

export function workTools(input: WorkToolsInput): ToolSet {
  const context = createWorkContext(input)
  const { checkpoint } = input
  // Antes de cambiar algo, cómo estaba (si no hay punto de restauración, nada).
  const save = (target: string) =>
    checkpoint?.before(target) ?? Promise.resolve()
  const where = (raw: string) => files.target(raw, context.paths)
  const ask = (name: string, action: (args: never) => WorkAction) =>
    ((args: never) => {
      try {
        return needsApproval(action(args), {
          mode: context.mode,
          allowed: context.allowed.has(name)
        })
      } catch {
        // Una ruta bloqueada no pregunta: la herramienta la rechaza.
        return false
      }
    }) as (args: unknown) => boolean
  const run = <T>(work: () => Promise<T>) =>
    work().catch((error: unknown) => {
      throw new ToolError(
        error instanceof Error ? error.message : String(error)
      )
    })

  return {
    fs_list: tool({
      description:
        "Lista una carpeta (archivos con tamaño y subcarpetas). `depth` 1 a 4 para ver dentro de las subcarpetas.",
      inputSchema: z.object({
        path: path.default("."),
        depth: z.number().int().min(1).max(4).default(1)
      }),
      needsApproval: ask("fs_list", ({ path }: { path: string }) => ({
        kind: "read",
        target: where(path)
      })),
      execute: ({ path, depth }) =>
        run(() => files.listDir(where(path).path, depth))
    }),
    fs_read: tool({
      description:
        "Lee un archivo de texto con números de línea. Para archivos largos usa `offset` (línea inicial) y `limit`.",
      inputSchema: z.object({
        path,
        offset: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(4000).optional()
      }),
      needsApproval: ask("fs_read", ({ path }: { path: string }) => ({
        kind: "read",
        target: where(path)
      })),
      execute: ({ path, offset, limit }) =>
        run(() => files.readText(where(path).path, offset, limit))
    }),
    fs_write: tool({
      description:
        "Crea un archivo o lo reemplaza entero con `content` (crea las carpetas que falten). Para cambiar una parte usa fs_edit.",
      inputSchema: z.object({ path, content: z.string().max(2_000_000) }),
      needsApproval: ask("fs_write", ({ path }: { path: string }) => {
        const target = where(path)
        // Un archivo nuevo es "crear"; reemplazar uno que existe, "escribir".
        return existsSync(target.path)
          ? { kind: "write", targets: [target] }
          : { kind: "create", target }
      }),
      execute: ({ path, content }) =>
        run(async () => {
          const target = where(path).path
          await save(target)
          return files.writeText(target, content)
        })
    }),
    fs_edit: tool({
      description:
        "Cambia un texto exacto de un archivo por otro. `oldText` debe aparecer una sola vez (o usa `replaceAll`). Lee el archivo antes.",
      inputSchema: z.object({
        path,
        oldText: z.string().min(1),
        newText: z.string(),
        replaceAll: z.boolean().default(false)
      }),
      needsApproval: ask("fs_edit", ({ path }: { path: string }) => ({
        kind: "write",
        targets: [where(path)]
      })),
      execute: ({ path, oldText, newText, replaceAll }) =>
        run(async () => {
          const target = where(path).path
          await save(target)
          return files.editText(target, oldText, newText, replaceAll)
        })
    }),
    fs_mkdir: tool({
      description: "Crea una carpeta (y las que falten en el camino).",
      inputSchema: z.object({ path }),
      needsApproval: ask("fs_mkdir", ({ path }: { path: string }) => ({
        kind: "create",
        target: where(path)
      })),
      execute: ({ path }) =>
        run(async () => {
          const target = where(path).path
          await save(target)
          return files.makeDir(target)
        })
    }),
    fs_move: tool({
      description:
        "Mueve o renombra un archivo o carpeta. Si `to` es una carpeta existente, lo mete dentro. No sobrescribe.",
      inputSchema: z.object({ from: path, to: path }),
      needsApproval: ask(
        "fs_move",
        ({ from, to }: { from: string; to: string }) => ({
          kind: "write",
          targets: [where(from), where(to)]
        })
      ),
      execute: ({ from, to }) =>
        run(async () => {
          const moved = await files.move(where(from).path, where(to).path)
          await checkpoint?.moved(moved.from, moved.to)
          return moved
        })
    }),
    fs_copy: tool({
      description:
        "Copia un archivo o carpeta (con todo su contenido). No sobrescribe.",
      inputSchema: z.object({ from: path, to: path }),
      needsApproval: ask(
        "fs_copy",
        ({ from, to }: { from: string; to: string }) => ({
          kind: "write",
          targets: [where(to), ...(where(from).sensitive ? [where(from)] : [])]
        })
      ),
      execute: ({ from, to }) =>
        run(async () => {
          const copied = await files.copy(where(from).path, where(to).path)
          // Lo copiado no existía (copy no sobrescribe): deshacer lo quita.
          await save(copied.to).catch(() => {})
          return copied
        })
    }),
    fs_delete: tool({
      description:
        "Borra un archivo o carpeta enviándolo a la Papelera de reciclaje (se puede recuperar). Siempre pide permiso.",
      inputSchema: z.object({ path }),
      needsApproval: ask("fs_delete", ({ path }: { path: string }) => ({
        kind: "delete",
        target: where(path)
      })),
      execute: ({ path }) =>
        run(async () => {
          const target = where(path)
          if (
            target.path === context.paths.workspace ||
            target.path === context.paths.home
          ) {
            throw new files.WorkError(
              "No borro la carpeta de trabajo ni tu carpeta personal."
            )
          }
          const info = await stat(target.path)
          await save(target.path)
          await sendToRecycleBin(target.path, info.isDirectory())
          return { deleted: target.path, toRecycleBin: true }
        })
    }),
    fs_find: tool({
      description:
        "Busca archivos por nombre con un patrón (`*.pdf`, `**/informe*.docx`, `src/**/*.ts`) dentro de una carpeta.",
      inputSchema: z.object({
        pattern: z.string().min(1).max(200),
        path: path.default(".")
      }),
      needsApproval: ask("fs_find", ({ path }: { path: string }) => ({
        kind: "read",
        target: where(path)
      })),
      execute: ({ pattern, path }) =>
        run(() => files.findFiles(where(path).path, pattern))
    }),
    fs_grep: tool({
      description:
        "Busca texto (expresión regular, sin distinguir mayúsculas) dentro de los archivos de una carpeta. `glob` filtra qué archivos (`*.ts`).",
      inputSchema: z.object({
        pattern: z.string().min(1).max(300),
        path: path.default("."),
        glob: z.string().max(200).optional()
      }),
      needsApproval: ask("fs_grep", ({ path }: { path: string }) => ({
        kind: "read",
        target: where(path)
      })),
      execute: ({ pattern, path, glob }) =>
        run(() => files.grepFiles(where(path).path, pattern, glob))
    }),
    fs_info: tool({
      description: "Tamaño, tipo y fechas de un archivo o carpeta.",
      inputSchema: z.object({ path }),
      needsApproval: ask("fs_info", ({ path }: { path: string }) => ({
        kind: "read",
        target: where(path)
      })),
      execute: ({ path }) => run(() => files.info(where(path).path))
    }),
    sh_run: tool({
      description:
        "Ejecuta un comando de PowerShell y devuelve su salida y código de salida. `cwd` por defecto es la carpeta de trabajo. Para servidores o procesos que no terminan usa sh_start.",
      inputSchema: z.object({
        command: z.string().min(1).max(8000),
        cwd: path.optional(),
        timeoutSeconds: z.number().int().min(1).max(600).optional()
      }),
      needsApproval: ask(
        "sh_run",
        ({ command, cwd }: { command: string; cwd?: string }) => ({
          kind: "command",
          risk: classifyCommand(command),
          cwd: where(cwd ?? ".")
        })
      ),
      execute: ({ command, cwd, timeoutSeconds }) =>
        run(async () => {
          if (classifyCommand(command) !== "readOnly") {
            await checkpoint?.command(command)
          }
          return runCommand(
            command,
            where(cwd ?? ".").path,
            timeoutSeconds ? timeoutSeconds * 1000 : undefined
          )
        })
    }),
    sh_start: tool({
      description:
        "Arranca un comando largo en segundo plano (p. ej. `npm run dev`) y devuelve su id. Lee su salida con sh_read y páralo con sh_stop.",
      inputSchema: z.object({
        command: z.string().min(1).max(8000),
        cwd: path.optional()
      }),
      needsApproval: ask(
        "sh_start",
        ({ command, cwd }: { command: string; cwd?: string }) => ({
          kind: "command",
          risk: classifyCommand(command),
          cwd: where(cwd ?? ".")
        })
      ),
      execute: ({ command, cwd }) =>
        run(async () => {
          if (classifyCommand(command) !== "readOnly") {
            await checkpoint?.command(command)
          }
          return startBackground(command, where(cwd ?? ".").path)
        })
    }),
    sh_read: tool({
      description:
        "Lo nuevo que escribió un proceso de sh_start (espera `waitSeconds` antes de leer). Sin id, lista los procesos.",
      inputSchema: z.object({
        id: z.string().max(20).optional(),
        waitSeconds: z.number().min(0).max(15).default(2)
      }),
      execute: ({ id, waitSeconds }) =>
        run(async () =>
          id ? readBackground(id, waitSeconds * 1000) : listBackground()
        )
    }),
    sh_stop: tool({
      description: "Detiene un proceso arrancado con sh_start.",
      inputSchema: z.object({ id: z.string().max(20) }),
      execute: ({ id }) => run(async () => stopBackground(id))
    }),
    sys_info: tool({
      description:
        "Información completa del equipo: Windows, fabricante y modelo, procesador y su uso, memoria, GPU, discos con espacio libre, batería, Wi-Fi, red y tiempo encendido.",
      inputSchema: z.object({}),
      execute: () => run(systemInfo)
    }),
    sys_processes: tool({
      description:
        "Los programas que más usan procesador o memoria (con pid). `filter` busca por nombre.",
      inputSchema: z.object({
        sort: z.enum(["cpu", "memory"]).default("memory"),
        limit: z.number().int().min(1).max(50).default(10),
        filter: z.string().max(60).optional()
      }),
      execute: ({ sort, limit, filter }) =>
        run(() => listProcesses(sort, limit, filter))
    }),
    sys_kill: tool({
      description:
        "Cierra un programa por su pid o nombre. Siempre pide permiso.",
      inputSchema: z.object({
        pid: z.number().int().positive().optional(),
        name: z.string().max(80).optional()
      }),
      needsApproval: () => true,
      execute: (args) => run(() => killProcess(args))
    })
  }
}

export type { WorkContext }
