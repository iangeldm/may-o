import { classifyCommand } from "@may-o/agent/commands"
import { isWorkTool } from "./work-names"

/*
 * Cómo se cuentan los pasos del agente en el chat y en la voz ("Creó la
 * carpeta Facturas", "Ejecutando `npm test`…") y por qué pide permiso. Sin
 * Node: corre en la página.
 */

interface WorkLabel {
  /** Lo que hizo, en pasado. */
  label: string
  /** Lo que está haciendo. */
  runningLabel: string
  /** Lo que va a hacer, para la pregunta de permiso ("borrar Facturas"). */
  intent: string
}

type Input = Record<string, unknown>

const GITHUB_LABELS: Record<string, string> = {
  status: "el repo en GitHub",
  pr_list: "los pull requests",
  pr_checks: "los checks del PR",
  pr_diff: "el diff del PR",
  issue_list: "los issues"
}

const LSP_LABELS: Record<string, string> = {
  definition: "dónde se define algo de",
  references: "dónde se usa algo de",
  hover: "el tipo de algo en",
  symbols: "los símbolos de",
  workspace_symbols: "los símbolos del proyecto desde"
}

export function describeWorkTool(name: string, input: Input): WorkLabel | null {
  if (!isWorkTool(name)) return null
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string) : ""
  const short = (value: string) => {
    const clean = value.replace(/[\\/]+$/, "")
    return clean.split(/[\\/]/).pop() || clean || "."
  }
  const command = clip(text("command"), 60)

  switch (name) {
    case "fs_list":
      return trio(
        `Revisó ${short(text("path") || ".")}`,
        `Revisando ${short(text("path") || ".")}…`,
        `ver ${short(text("path") || ".")}`
      )
    case "fs_read":
      return trio(
        `Leyó ${short(text("path"))}`,
        `Leyendo ${short(text("path"))}…`,
        `leer ${short(text("path"))}`
      )
    case "fs_write":
      return trio(
        `Escribió ${short(text("path"))}`,
        `Escribiendo ${short(text("path"))}…`,
        `escribir ${short(text("path"))}`
      )
    case "fs_edit":
      return trio(
        `Editó ${short(text("path"))}`,
        `Editando ${short(text("path"))}…`,
        `editar ${short(text("path"))}`
      )
    case "apply_patch": {
      const files = patchFiles(text("patch"))
      const what =
        files.length === 1 ? short(files[0] ?? "") : `${files.length} archivos`
      return trio(`Cambió ${what}`, `Cambiando ${what}…`, `cambiar ${what}`)
    }
    case "vision_analyze":
      return trio(
        `Miró ${short(text("path"))}`,
        `Mirando ${short(text("path"))}…`,
        `mirar ${short(text("path"))}`
      )
    case "image_generate":
      return trio(
        "Creó una imagen",
        "Creando una imagen…",
        `crear una imagen${text("path") ? ` en ${short(text("path"))}` : ""}`
      )
    case "lsp": {
      const what = `${LSP_LABELS[text("operation")] ?? "el código de"} ${short(text("path"))}`
      return trio(
        `Consultó ${what}`,
        `Consultando ${what}…`,
        `consultar ${what}`
      )
    }
    case "github": {
      const number = typeof input.number === "number" ? ` #${input.number}` : ""
      const what =
        text("action") === "pr_view"
          ? `el PR${number}`
          : text("action") === "issue_view"
            ? `el issue${number}`
            : `${GITHUB_LABELS[text("action")] ?? "GitHub"}${number}`
      return trio(`Revisó ${what}`, `Revisando ${what}…`, `revisar ${what}`)
    }
    case "github_publish": {
      if (text("action") === "comment") {
        const where = `#${String(input.number ?? "?")}`
        return trio(
          `Comentó en ${where}`,
          `Comentando en ${where}…`,
          `comentar en ${where} de GitHub`
        )
      }
      const title = `«${clip(text("title"), 60)}»`
      return trio(
        `Abrió el PR ${title}`,
        `Abriendo el PR ${title}…`,
        `subir la rama y abrir el PR ${title}`
      )
    }
    case "fs_mkdir":
      return trio(
        `Creó la carpeta ${short(text("path"))}`,
        `Creando la carpeta ${short(text("path"))}…`,
        `crear la carpeta ${short(text("path"))}`
      )
    case "fs_move":
      return trio(
        `Movió ${short(text("from"))} a ${short(text("to"))}`,
        `Moviendo ${short(text("from"))}…`,
        `mover ${short(text("from"))} a ${short(text("to"))}`
      )
    case "fs_copy":
      return trio(
        `Copió ${short(text("from"))} a ${short(text("to"))}`,
        `Copiando ${short(text("from"))}…`,
        `copiar ${short(text("from"))} a ${short(text("to"))}`
      )
    case "fs_delete":
      return trio(
        `Envió ${short(text("path"))} a la Papelera`,
        `Borrando ${short(text("path"))}…`,
        `borrar ${short(text("path"))}`
      )
    case "fs_find":
      return trio(
        `Buscó ${text("pattern")}`,
        `Buscando ${text("pattern")}…`,
        `buscar ${text("pattern")}`
      )
    case "fs_grep":
      return trio(
        `Buscó «${clip(text("pattern"), 40)}» en los archivos`,
        `Buscando «${clip(text("pattern"), 40)}»…`,
        "buscar en los archivos"
      )
    case "fs_info":
      return trio(
        `Revisó ${short(text("path"))}`,
        `Revisando ${short(text("path"))}…`,
        `ver ${short(text("path"))}`
      )
    case "sh_run":
      return trio(
        `Ejecutó ${command}`,
        `Ejecutando ${command}…`,
        `ejecutar ${command}`
      )
    case "sh_start":
      return trio(
        `Arrancó ${command}`,
        `Arrancando ${command}…`,
        `arrancar ${command}`
      )
    case "sh_read":
      return trio(
        "Revisó un proceso",
        "Revisando un proceso…",
        "revisar un proceso"
      )
    case "sh_stop":
      return trio(
        "Detuvo un proceso",
        "Deteniendo un proceso…",
        "detener un proceso"
      )
    case "sys_info":
      return trio(
        "Revisó el equipo",
        "Revisando el equipo…",
        "revisar el equipo"
      )
    case "sys_screen":
      return trio("Miró la pantalla", "Mirando la pantalla…", "ver tu pantalla")
    case "sys_processes":
      return trio(
        "Revisó los programas abiertos",
        "Revisando los programas…",
        "ver los programas"
      )
    case "sys_kill": {
      const target =
        text("name") || (input.pid ? `el proceso ${input.pid}` : "un programa")
      return trio(`Cerró ${target}`, `Cerrando ${target}…`, `cerrar ${target}`)
    }
    default:
      return trio(`Usó ${name}`, `Usando ${name}…`, `usar ${name}`)
  }
}

/** Las rutas que toca un parche de apply_patch. */
function patchFiles(patch: string): string[] {
  return [...patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map(
    (match) => (match[1] ?? "").trim()
  )
}

/** Por qué pide permiso, para la tarjeta (sin saber la carpeta de trabajo). */
export function workApprovalHint(name: string, input: Input): string {
  if (name === "fs_delete") return "Va a la Papelera (se puede recuperar)."
  if (name === "github_publish") {
    return "Se publica en GitHub con tu cuenta: otras personas lo verán."
  }
  if (name === "sys_kill")
    return "Cierra un programa: lo que no esté guardado se pierde."
  if (name === "sh_run" || name === "sh_start") {
    const risk = classifyCommand(String(input.command ?? ""))
    return risk === "dangerous"
      ? "Comando que borra, apaga o cambia el sistema."
      : "Ejecuta un comando en tu equipo."
  }
  if (name.startsWith("fs_read") || name === "fs_list" || name === "fs_grep") {
    return "Puede tener datos sensibles (claves, contraseñas)."
  }
  return "Fuera de la carpeta de trabajo o en un archivo sensible."
}

/**
 * "Sí, siempre" solo vale para comandos normales: lo peligroso, borrar y
 * escribir fuera de la carpeta preguntan siempre (approval.ts).
 */
export function canAllowAlways(name: string, input: Input): boolean {
  if (!isWorkTool(name)) return true
  if (name !== "sh_run" && name !== "sh_start") return false
  return classifyCommand(String(input.command ?? "")) !== "dangerous"
}

function trio(label: string, runningLabel: string, intent: string): WorkLabel {
  return { label, runningLabel, intent }
}

function clip(text: string, max: number) {
  const line = text.replace(/\s+/g, " ").trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}
