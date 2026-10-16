/*
 * Búsqueda difusa para las listas de la TUI (modelos, comandos, archivos,
 * sesiones): las letras de lo escrito tienen que aparecer en orden. Gana lo
 * que empieza igual, lo que calza al inicio de una palabra y lo más corto.
 */

/** Puntaje de `needle` en `text` (mayor es mejor) o `null` si no calza. */
export function fuzzyScore(needle: string, text: string): number | null {
  const query = needle.toLowerCase().replace(/\s+/g, "")
  if (!query) return 0
  const hay = text.toLowerCase()
  if (hay.startsWith(query)) return 1000 - hay.length
  const at = hay.indexOf(query)
  if (at !== -1) return 800 - at - hay.length / 10

  let score = 0
  let from = 0
  let previous = -2
  for (const char of query) {
    const found = hay.indexOf(char, from)
    if (found === -1) return null
    // Las letras seguidas y las que empiezan una palabra valen más.
    if (found === previous + 1) score += 6
    if (found === 0 || /[\s/:._-]/.test(hay[found - 1])) score += 8
    score -= Math.min(found - from, 10)
    previous = found
    from = found + 1
  }
  return 400 + score - hay.length / 10
}

/** Los que calzan, el mejor primero. `keys` dice dónde buscar en cada uno. */
export function fuzzyFilter<T>(
  items: T[],
  needle: string,
  keys: (item: T) => string[]
): T[] {
  if (!needle.trim()) return items
  return items
    .map((item) => {
      const scores = keys(item)
        .map((key, index) => {
          const score = fuzzyScore(needle, key)
          // La primera clave (el título) pesa más que las demás.
          return score === null ? null : score + (index === 0 ? 100 : 0)
        })
        .filter((score): score is number => score !== null)
      return { item, score: scores.length ? Math.max(...scores) : null }
    })
    .filter(
      (entry): entry is { item: T; score: number } => entry.score !== null
    )
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item)
}
