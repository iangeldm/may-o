import type { ApprovalMode } from "../types"

/*
 * Nombres de las herramientas. Las de May-O tienen nombre fijo; las de un
 * servidor MCP llevan delante el nombre de la conexión ("deepwiki__ask"),
 * así dos servidores pueden tener una herramienta con el mismo nombre. Lo
 * usan el servidor (al armarlas) y el chat (al mostrarlas).
 */

/** Separa la conexión de la herramienta en el nombre que ve el modelo. */
const SEPARATOR = "__"

/** Las herramientas propias de May-O y cómo se muestran en el chat. */
const BUILTIN_TOOLS = {
  load_skill: "Usó una skill",
  search_documents: "Buscó en los documentos del proyecto",
  remember: "Guardar en la memoria del proyecto",
  read_url: "Leyó una página",
  current_datetime: "Consultó la fecha y la hora"
} as const

type BuiltinToolName = keyof typeof BUILTIN_TOOLS

/** "Mi Servidor", "search.docs" → "mi_servidor__search_docs" (máx. 64). */
export function toolKey(connectionName: string, toolName: string): string {
  return `${slug(connectionName, 20)}${SEPARATOR}${slug(toolName, 42)}`
}

/** Cómo se lee una herramienta en el chat: "DeepWiki · ask" o su texto propio. */
export function toolLabel(
  name: string,
  connections: { key: string; name: string }[] = []
): string {
  if (name in BUILTIN_TOOLS) return BUILTIN_TOOLS[name as BuiltinToolName]

  const [prefix, ...rest] = name.split(SEPARATOR)
  if (rest.length === 0) return name
  const connection = connections.find((item) => item.key === prefix)
  return `${connection?.name ?? prefix} · ${rest.join(SEPARATOR)}`
}

/** El prefijo con el que una conexión firma sus herramientas. */
export function connectionKey(connectionName: string): string {
  return slug(connectionName, 20)
}

/** Las opciones de cuándo pide permiso una conexión, como se muestran. */
export const APPROVAL_MODES: { value: ApprovalMode; label: string }[] = [
  { value: "writes", label: "Solo si cambia algo" },
  { value: "always", label: "Siempre" },
  { value: "never", label: "Nunca" }
]

/**
 * ¿Hay que pedir permiso antes de usarla? Nunca si la persona la dejó
 * permitida "siempre" o la conexión dice "nunca". En modo "writes", solo las
 * que no dicen ser de lectura (`readOnlyHint` es una pista del servidor, así
 * que ante la duda se pregunta).
 */
export function requiresApproval({
  mode,
  readOnly,
  allowed
}: {
  mode: ApprovalMode
  readOnly: boolean
  allowed: boolean
}): boolean {
  if (allowed || mode === "never") return false
  return mode === "always" || !readOnly
}

function slug(value: string, max: number): string {
  const clean = value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_")
  return clean.slice(0, max) || "tool"
}
