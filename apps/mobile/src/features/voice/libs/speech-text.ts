// Copiado de may-o/src/features/voice/libs/speech-text.ts (scripts/sync-shared.mjs). No editar aquí.
/** Quita Markdown, código, emojis y enlaces para leer en voz alta. */
export function toSpeechText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, " (código en pantalla). ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*\|?[\s:|-]+\|[\s:|-]*$/gm, "") // separadores de tabla
    .replace(/^\s*([-*_])(\s*\1){2,}\s*$/gm, "") // líneas "---"
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+•]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[*_~>|#•]/g, " ")
    .replace(/\s+[-–—]\s+/g, ", ")
    .replace(/([^.!?:;,\s])\s*\n+/g, "$1. ")
    .replace(/\s+/g, " ")
    .replace(/\.(\s*\.)+/g, ".") // ".." o ". ." → "."
    .trim()
}
