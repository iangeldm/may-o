// Código en línea que es un comando, una ruta o datos (no se lee).
const TECHNICAL_CODE = /[\\/{}[\]=|$;<>]|(^|\s)--?\w|\s\S+\s/
// Una "palabra" que es una ruta: C:\…, \\servidor, ~/…, ./…, /a/b o a/b/c.
const PATH_TOKEN =
  /^(?:[a-z]:[\\/]|\\\\|~[\\/]|\.{1,2}[\\/]|\/\S+\/|\S+[\\/]\S+[\\/])\S*$/i

/**
 * Quita Markdown, código, rutas, comandos, emojis y enlaces para leer en voz
 * alta: lo técnico queda en pantalla, no se deletrea.
 */
export function toSpeechText(markdown: string): string {
  return withShortPaths(
    markdown
      .replace(/```[\s\S]*?(```|$)/g, " (código en pantalla). ")
      .replace(/`([^`]*)`/g, (_, code: string) =>
        TECHNICAL_CODE.test(code.trim()) ? " " : code
      )
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<\/?[a-z][^>]*>/gi, " ") // etiquetas HTML o <artifact …>
      .replace(/https?:\/\/\S+|www\.\S+/g, "")
      .replace(/^\s*at .+:\d+(:\d+)?\)?\s*$/gm, "") // pila de un error
      .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, "") // separadores de tabla
      .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "") // líneas "---"
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^\s*[-*+•]\s+/gm, "")
      .replace(/^\s*\d+[.)]\s+/gm, "")
  )
    .replace(/\{[^{}]*\}/g, " ") // JSON u objetos
    .replace(/%\w+%|\$env:\w+|\$\w+/gi, " ") // variables de entorno
    .replace(/(^|\s)--?[a-z][\w-]*/gi, "$1") // opciones de un comando
    .replace(/\b(?:0x)?[0-9a-f]{12,}\b|\b[0-9a-f]{8}-[0-9a-f-]{27,}\b/gi, " ")
    .replace(/\S{31,}/g, " ") // tokens, claves o hashes largos
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[*_~>|#•`=\\{}[\]<]/g, " ")
    .replace(/\s+[-–—]\s+/g, ", ")
    .replace(/([^.!?:;,\s])\s*\n+/g, "$1. ")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/([.,;:])(\s*[.,;:])+/g, "$1") // ".." o ", ." → uno
    .replace(/^[\s.,;:]+/, "")
    .trim()
}

/** Las rutas se dicen por su último nombre ("C:\a\informe.pdf" → "informe.pdf"). */
function withShortPaths(text: string): string {
  return text.replace(/[^\s"'«»()]+/g, (token) => {
    if (!PATH_TOKEN.test(token)) return token
    const trailing = /[.,;:!?]+$/.exec(token)?.[0] ?? ""
    const path = token.slice(0, token.length - trailing.length)
    const name =
      path
        .split(/[\\/]+/)
        .filter(Boolean)
        .at(-1) ?? ""
    return `${name.replace(/^[a-z]:$/i, "")}${trailing}`
  })
}
