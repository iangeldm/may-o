import type { InitProgressReport, MLCEngine } from "@mlc-ai/web-llm"

/*
 * El motor de los modelos del navegador. WebLLM se carga solo al usarlo
 * (pesa varios MB); el cálculo corre en la GPU con WebGPU. Hay un solo
 * motor: la GPU tiene un modelo cargado a la vez. (En un Web Worker no:
 * Turbopack copia el archivo del worker sin compilarlo.)
 */

let engine: Promise<MLCEngine> | null = null
let loadedId: string | null = null

/** WebGPU: lo que necesita WebLLM (Chrome y Edge de escritorio, entre otros). */
export function hasWebGPU(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator
}

function loadLibrary() {
  return import("@mlc-ai/web-llm")
}

function createEngine(): Promise<MLCEngine> {
  engine ??= loadLibrary().then(({ MLCEngine }) => new MLCEngine())
  return engine
}

export async function isDownloaded(id: string): Promise<boolean> {
  if (!hasWebGPU()) return false
  const { hasModelInCache } = await loadLibrary()
  return hasModelInCache(id)
}

/**
 * El motor con ese modelo listo. Si no estaba descargado, lo descarga
 * (`onProgress` va de 0 a 1 con el texto de WebLLM).
 */
export async function getEngine(
  id: string,
  onProgress?: (report: InitProgressReport) => void
): Promise<MLCEngine> {
  if (!hasWebGPU()) {
    throw new Error(
      "Tu navegador no tiene WebGPU. Usa Chrome o Edge en un computador."
    )
  }
  const current = await createEngine()
  if (loadedId !== id) {
    current.setInitProgressCallback(onProgress)
    await current.reload(id)
    current.setInitProgressCallback(undefined)
    loadedId = id
  }
  return current
}

/** Descarga el modelo (queda guardado en el navegador) y lo deja cargado. */
export async function download(
  id: string,
  onProgress: (report: InitProgressReport) => void
): Promise<void> {
  await getEngine(id, onProgress)
}

/** Lo borra del navegador (y lo descarga de la GPU si estaba cargado). */
export async function remove(id: string): Promise<void> {
  if (loadedId === id && engine) {
    await (await engine).unload()
    loadedId = null
  }
  const { deleteModelAllInfoInCache } = await loadLibrary()
  await deleteModelAllInfoInCache(id)
}

/** Corta la respuesta que se está escribiendo. */
export function stop(): void {
  if (engine) void engine.then((current) => current.interruptGenerate())
}
