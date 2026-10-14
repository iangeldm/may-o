import type { ModelInfo } from "@/libs/ai/models"
import {
  type ProviderId,
  findProvider,
  parseModelId
} from "@/libs/ai/providers"

/**
 * El modelo de tu servidor como lo ve el cuadro de texto: el único que se
 * ofrece (el agente de allá lo elige con sus claves). `local` = no usa las
 * claves de la cuenta.
 */
export function remoteModelInfo(
  modelId: string | undefined,
  server: string
): ModelInfo {
  const { source, modelId: name } = parseModelId(modelId || "custom:sin-modelo")
  return {
    id: modelId || "custom:sin-modelo",
    name: modelId ? `${name} · ${server}` : `Sin modelo · ${server}`,
    provider: server,
    source: (findProvider(source)?.id ?? "custom") as ProviderId,
    contextLength: 0,
    vision: false,
    reasoning: false,
    tools: true,
    free: false,
    local: true
  }
}
