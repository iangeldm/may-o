import type { ImageModelV4, LanguageModelV4 } from "@ai-sdk/provider"
import "server-only"
import { isDirectModel } from "@/libs/ai/local-providers"
import { findProvider, parseModelId } from "@/libs/ai/providers"
import { createDirectImageModel, createDirectModel } from "./direct-model"
import { readLocalCredentials } from "./local-credentials"
import {
  checkModel,
  remoteImageModel,
  remoteLanguageModel
} from "./remote-model"

/*
 * El modelo de Work, la voz y los trabajos programados. Tres caminos:
 *
 *   - local (Ollama, LM Studio, llama.cpp…): directo, sin red ni cuenta
 *   - clave propia del equipo para ese proveedor: directo al proveedor
 *   - si no: por May-O Server (su clave y su límite de gasto)
 */

export interface ResolvedModel {
  model: LanguageModelV4
  /** El proveedor y el id sin proveedor (para opciones de razonamiento y costo). */
  source: string
  modelId: string
  /** Se llama desde este equipo (no cuenta para los límites de la cuenta). */
  direct: boolean
  spendWarning: string | null
}

export async function resolveWorkModel(
  id: string
): Promise<ResolvedModel | { error: string }> {
  const { source, modelId } = parseModelId(id)
  const credentials = await readLocalCredentials()
  const configured = new Set(credentials.map((item) => item.provider))
  if (isDirectModel(id, configured)) {
    const provider = findProvider(source)
    const credential = credentials.find((item) => item.provider === source) ?? {
      // Un local sin configurar: su dirección de siempre (Ollama en 11434…).
      provider: source,
      apiKey: "",
      baseUrl: provider?.baseUrl ?? null
    }
    return {
      model: createDirectModel(credential, modelId),
      source,
      modelId,
      direct: true,
      spendWarning: null
    }
  }
  const check = await checkModel(id)
  if ("error" in check) return check
  return {
    model: remoteLanguageModel(id, check),
    source: check.source,
    modelId: check.modelId,
    direct: false,
    spendWarning: check.spendWarning
  }
}

/**
 * El modelo de imágenes elegido en Configuración → Asistente: directo con la
 * clave de ese proveedor en este equipo, o por May-O Server con la de la
 * cuenta (`null`: ninguna de las dos).
 */
export async function resolveImageModel(
  id: string | undefined
): Promise<{ model: ImageModelV4; id: string } | null> {
  if (!id) return null
  const { source, modelId } = parseModelId(id)
  const credential = (await readLocalCredentials()).find(
    (item) => item.provider === source
  )
  const direct = credential ? createDirectImageModel(credential, modelId) : null
  if (direct) return { model: direct, id }
  const check = await checkModel(id)
  return "error" in check ? null : { model: remoteImageModel(id), id }
}
