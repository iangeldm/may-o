/*
 * Cómo se dice en una línea lo que hace una herramienta (la TUI, `mayo -p`
 * y los permisos), y las líneas de un diff para pintarlas.
 */

type Input = Record<string, unknown>

const str = (value: unknown, max = 120) => {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function describeTool(name: string, raw: unknown): string {
  const input = (raw ?? {}) as Input
  switch (name) {
    case "sh_run":
      return `$ ${str(input.command)}`
    case "sh_start":
      return `$ ${str(input.command)} (en segundo plano)`
    case "sh_read":
      return input.id
        ? `leer salida de ${str(input.id)}`
        : "procesos en segundo plano"
    case "sh_stop":
      return `detener ${str(input.id)}`
    case "fs_read":
      return `leer ${str(input.path)}`
    case "vision_analyze":
      return `mirar ${str(input.path)}`
    case "image_generate":
      return input.path
        ? `crear la imagen ${str(input.path)}`
        : "crear una imagen"
    case "fs_write":
      return `escribir ${str(input.path)}`
    case "fs_edit":
    case "fs_multi_edit":
      return `editar ${str(input.path)}`
    case "apply_patch": {
      const files = patchFiles(input.patch)
      return files.length === 1
        ? `parche en ${str(files[0])}`
        : `parche en ${files.length} archivos`
    }
    case "lsp":
      return `lsp ${str(input.operation)} ${str(input.query ?? input.path)}${input.line ? `:${String(input.line)}` : ""}`
    case "github":
      return `github ${str(input.action)}${input.number ? ` #${String(input.number)}` : ""}`
    case "github_publish":
      return input.action === "comment"
        ? `comentar en #${String(input.number ?? "?")} de GitHub`
        : `subir la rama y abrir el PR «${str(input.title, 80)}»`
    case "fs_delete":
      return `borrar ${str(input.path)} (a la Papelera)`
    case "fs_move":
      return `mover ${str(input.from)} → ${str(input.to)}`
    case "fs_copy":
      return `copiar ${str(input.from)} → ${str(input.to)}`
    case "fs_mkdir":
      return `crear carpeta ${str(input.path)}`
    case "fs_list":
      return `listar ${str(input.path ?? ".")}`
    case "fs_find":
      return `buscar archivos ${str(input.pattern)}`
    case "fs_grep":
      return `buscar «${str(input.pattern, 60)}»`
    case "fs_info":
      return `info de ${str(input.path)}`
    case "sys_info":
      return "información del equipo"
    case "sys_processes":
      return "procesos del equipo"
    case "sys_kill":
      return `cerrar ${str(input.name ?? input.pid)}`
    case "task":
      return `subagente: ${str(input.description ?? input.prompt, 80)}`
    case "todo":
      return "lista de tareas"
    case "memory":
      return "memoria"
    case "load_skill":
    case "read_skill_file":
      return `skill ${str(input.name ?? input.skill)}`
    default: {
      const text = str(JSON.stringify(input), 80)
      return text && text !== "{}" ? `${name} ${text}` : name
    }
  }
}

/** Las rutas que toca un parche de apply_patch. */
function patchFiles(patch: unknown): string[] {
  return [
    ...String(patch ?? "").matchAll(
      /^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm
    )
  ].map((match) => (match[1] ?? "").trim())
}

export type DiffLine = { kind: "add" | "del" | "hunk" | "ctx"; text: string }

/** Un diff unificado → líneas para pintar (sin las cabeceras ---/+++). */
export function diffLines(diff: string, max = 200): DiffLine[] {
  const lines: DiffLine[] = []
  for (const line of diff.split("\n")) {
    if (/^(===|---|\+\+\+|Index:)/.test(line)) continue
    if (line.startsWith("@@")) lines.push({ kind: "hunk", text: line })
    else if (line.startsWith("+")) lines.push({ kind: "add", text: line })
    else if (line.startsWith("-")) lines.push({ kind: "del", text: line })
    else if (line.trim()) lines.push({ kind: "ctx", text: line })
    if (lines.length >= max) break
  }
  return lines
}

/** Lo que cambiaría una edición, antes de aprobarla. */
export function previewOf(name: string, raw: unknown): DiffLine[] {
  const input = (raw ?? {}) as Input
  const block = (text: unknown, kind: "add" | "del", max = 12) => {
    const all = String(text ?? "").split("\n")
    const shown = all.slice(0, max).map((line) => ({
      kind,
      text: `${kind === "add" ? "+" : "-"}${line}`
    }))
    return all.length > max
      ? [
          ...shown,
          { kind: "ctx" as const, text: `  … ${all.length - max} líneas más` }
        ]
      : shown
  }
  if (name === "fs_edit") {
    return [...block(input.oldText, "del"), ...block(input.newText, "add")]
  }
  if (name === "fs_multi_edit" && Array.isArray(input.edits)) {
    return (input.edits as Input[])
      .slice(0, 4)
      .flatMap((edit) => [
        ...block(edit.oldText, "del", 6),
        ...block(edit.newText, "add", 6)
      ])
  }
  if (name === "fs_write") return block(input.content, "add")
  if (name === "apply_patch") {
    return diffLines(String(input.patch ?? ""), 40).filter(
      (line) => line.kind !== "ctx" || !line.text.startsWith("***")
    )
  }
  return []
}
