/*
 * Comandos "/" del cuadro de texto: "/resumir este texto" usa la skill con
 * el comando "resumir". Lo usan el menú del composer y el servidor.
 */

/** Así se escribe un comando: minúsculas, números y guiones (2 a 24). */
export const COMMAND_PATTERN = /^[a-z0-9-]{2,24}$/

/** "/resumir hola" → { command: "resumir", rest: "hola" }; `null` si no empieza con "/". */
export function parseCommand(
  text: string
): { command: string; rest: string } | null {
  const match = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/.exec(text.trimStart())
  if (!match) return null
  return { command: match[1], rest: (match[2] ?? "").trim() }
}

/**
 * Lo que se está escribiendo como comando, para filtrar el menú: "/res" →
 * "res"; `null` si el texto no es solo "/algo" (sin espacio todavía).
 */
export function commandQuery(text: string): string | null {
  const match = /^\/([a-z0-9-]*)$/.exec(text)
  return match ? match[1] : null
}

/** "  /Resumir " → "resumir" (lo que se guarda); `null` si queda vacío. */
export function normalizeCommand(value: string): string | null {
  const command = value.trim().replace(/^\//, "").toLowerCase()
  return command || null
}
