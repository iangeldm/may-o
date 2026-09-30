/**
 * Tokens por segundo mientras escribía: desde el primer token hasta el final
 * (la espera antes de empezar no cuenta). `null` si no hay cómo medirlo.
 */
export function tokensPerSecond({
  firstTokenAt,
  finishedAt,
  outputTokens
}: {
  firstTokenAt: number | null
  finishedAt: number
  outputTokens: number
}): number | null {
  const writingMs = firstTokenAt === null ? 0 : finishedAt - firstTokenAt
  if (writingMs <= 0 || outputTokens <= 0) return null
  return outputTokens / (writingMs / 1000)
}

/** 850 → "850 ms", 2400 → "2.4 s". */
export function formatMs(ms: number | null): string {
  if (ms === null) return "—"
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

/** 42.37 → "42.4 tok/s". */
export function formatSpeed(tokensPerSecond: number | null): string {
  if (tokensPerSecond === null) return "—"
  return `${tokensPerSecond.toFixed(1)} tok/s`
}
