import type { ModelInfo } from "@/libs/ai/models"

/*
 * Los modelos que se pueden descargar para correr en el navegador (WebLLM).
 * Una lista corta: los que caben en un computador normal y responden bien en
 * español. El id es el de `prebuiltAppConfig` de @mlc-ai/web-llm.
 */

export interface BrowserModel {
  /** El id de WebLLM, p. ej. "Qwen2.5-1.5B-Instruct-q4f16_1-MLC". */
  id: string
  name: string
  /** Quién lo hizo ("Alibaba", "Meta"…). */
  maker: string
  /** Memoria de video que usa (MB): más o menos lo que se descarga. */
  sizeMb: number
  contextLength: number
}

export const BROWSER_MODELS: BrowserModel[] = [
  {
    id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    name: "Qwen2.5 0.5B",
    maker: "Alibaba",
    sizeMb: 945,
    contextLength: 4096
  },
  {
    id: "Llama-3.2-1B-Instruct-q4f16_1-MLC",
    name: "Llama 3.2 1B",
    maker: "Meta",
    sizeMb: 879,
    contextLength: 4096
  },
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    name: "Qwen2.5 1.5B",
    maker: "Alibaba",
    sizeMb: 1630,
    contextLength: 4096
  },
  {
    id: "SmolLM2-1.7B-Instruct-q4f16_1-MLC",
    name: "SmolLM2 1.7B",
    maker: "Hugging Face",
    sizeMb: 1774,
    contextLength: 4096
  },
  {
    id: "gemma-2-2b-it-q4f16_1-MLC",
    name: "Gemma 2 2B",
    maker: "Google",
    sizeMb: 1895,
    contextLength: 4096
  },
  {
    id: "Llama-3.2-3B-Instruct-q4f16_1-MLC",
    name: "Llama 3.2 3B",
    maker: "Meta",
    sizeMb: 2264,
    contextLength: 4096
  },
  {
    id: "Phi-3.5-mini-instruct-q4f16_1-MLC",
    name: "Phi 3.5 mini",
    maker: "Microsoft",
    sizeMb: 3672,
    contextLength: 4096
  }
]

export const BROWSER_PREFIX = "browser:"

/** Cómo lo ve el selector: gratis, sin herramientas ni imágenes. */
export function browserModelInfo(model: BrowserModel): ModelInfo {
  return {
    id: `${BROWSER_PREFIX}${model.id}`,
    name: model.name,
    provider: model.maker,
    source: "browser",
    contextLength: model.contextLength,
    vision: false,
    reasoning: false,
    tools: false,
    free: true
  }
}

export function findBrowserModel(id: string): BrowserModel | undefined {
  const webLlmId = id.startsWith(BROWSER_PREFIX)
    ? id.slice(BROWSER_PREFIX.length)
    : id
  return BROWSER_MODELS.find((model) => model.id === webLlmId)
}
