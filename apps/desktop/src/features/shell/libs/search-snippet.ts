// Letras a cada lado de la coincidencia.
const AROUND = 40

/**
 * El pedazo del mensaje donde está lo buscado, partido en antes / coincidencia
 * / después para resaltarlo. Sin coincidencia, el inicio del texto.
 */
export function searchSnippet(text: string, query: string) {
  const clean = text.replace(/\s+/g, " ").trim()
  const at = clean.toLowerCase().indexOf(query.trim().toLowerCase())
  if (!query.trim() || at < 0) {
    return { before: clean.slice(0, AROUND * 2), match: "", after: "" }
  }

  const start = Math.max(0, at - AROUND)
  const end = at + query.trim().length
  return {
    before: (start > 0 ? "…" : "") + clean.slice(start, at),
    match: clean.slice(at, end),
    after:
      clean.slice(end, end + AROUND) + (end + AROUND < clean.length ? "…" : "")
  }
}
