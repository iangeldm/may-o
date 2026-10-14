import type { LanguageModelV4 } from "@ai-sdk/provider"
import { isContextOverflow, modelFacts, peek } from "./retry"

/*
 * Respaldo de proveedor: si el modelo falla antes de mandar nada (ya pasados
 * sus reintentos: clave mala, sin cupo, el servidor local apagado, sin red),
 * el mismo paso sigue con el siguiente modelo configurado. A mitad de una
 * respuesta no se cambia (no se puede repetir lo ya dicho). Un contexto
 * desbordado no pasa: eso se compacta. Cancelar tampoco.
 */

export interface FallbackModel {
  model: LanguageModelV4
  /** "proveedor:modelo", para avisar a cuál pasó. */
  id: string
}

export interface FallbackSwitch {
  from: string
  to: string
  /** Por qué falló el anterior (corto). */
  reason: string
}

export function withFallback(
  primary: FallbackModel,
  backups: FallbackModel[],
  onSwitch?: (info: FallbackSwitch) => void
): LanguageModelV4 {
  const chain = [primary, ...backups]
  return {
    ...modelFacts(primary.model),
    doGenerate: primary.model.doGenerate.bind(primary.model),
    async doStream(options) {
      let lastError: unknown
      for (let index = 0; index < chain.length; index++) {
        const current = chain[index]
        try {
          const result = await current.model.doStream(options)
          const first = await peek(result.stream)
          if (first.error) throw first.error
          return { ...result, stream: first.stream }
        } catch (error) {
          lastError = error
          const next = chain[index + 1]
          if (!next || !canFallBack(error, options.abortSignal)) throw error
          onSwitch?.({
            from: current.id,
            to: next.id,
            reason: shortReason(error)
          })
        }
      }
      throw lastError
    }
  }
}

function canFallBack(error: unknown, signal?: AbortSignal) {
  if (signal?.aborted) return false
  if ((error as { name?: string } | null)?.name === "AbortError") return false
  return !isContextOverflow(error)
}

function shortReason(error: unknown): string {
  const text = String((error as { message?: unknown })?.message ?? error)
  if (/401|403|unauthori[sz]ed|invalid.*key|api key/i.test(text)) {
    return "la clave no sirve"
  }
  if (/402|quota|credit|insufficient|billing/i.test(text)) return "sin saldo"
  if (/404|not.?found|does not exist|unknown model/i.test(text)) {
    return "ese modelo no existe"
  }
  if (/econnrefused|fetch failed|enotfound|network|offline/i.test(text)) {
    return "no responde"
  }
  if (/429|rate.?limit|overloaded|capacity|529|50\d/i.test(text)) {
    return "está ocupado"
  }
  return "falló"
}
