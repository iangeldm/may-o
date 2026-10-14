// Copiado de may-o/src/libs/ai/speed.ts (scripts/sync-shared.mjs). No editar aquí.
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

/** Las cifras de una respuesta, medidas donde se escribe. */
export interface SpeedFacts {
  /** Cuánto tardó en empezar a escribir (ms). */
  firstTokenMs: number | null
  durationMs: number
  tokensPerSecond: number | null
}

/**
 * Mide una respuesta: se crea al pedirla, `wrote()` en cada trozo de texto y
 * `finish()` al terminar. Lo usan el chat, la batalla y los modelos del
 * navegador.
 */
export function createSpeedMeter() {
  const startedAt = Date.now()
  let firstTokenAt: number | null = null

  return {
    wrote() {
      firstTokenAt ??= Date.now()
    },
    finish(outputTokens: number): SpeedFacts {
      const finishedAt = Date.now()
      return {
        firstTokenMs: firstTokenAt === null ? null : firstTokenAt - startedAt,
        durationMs: finishedAt - startedAt,
        tokensPerSecond: tokensPerSecond({
          firstTokenAt,
          finishedAt,
          outputTokens
        })
      }
    }
  }
}
