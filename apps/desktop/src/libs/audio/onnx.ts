import type * as Ort from "onnxruntime-web"

/*
 * onnxruntime-web se carga en tiempo de ejecución desde /ort/ (lo copia
 * scripts/prepare-voice.mjs) y no por el bundler: su glue de WebAssembly hace
 * imports dinámicos que Turbopack no sabe empaquetar.
 */

export type OrtModule = typeof Ort

const ORT_URL = "/ort/ort.wasm.min.mjs"

let loading: Promise<OrtModule> | null = null

export function loadOrt(): Promise<OrtModule> {
  loading ??= import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ ORT_URL
  ).then((ort: OrtModule) => {
    ort.env.wasm.wasmPaths = "/ort/"
    // Sin aislamiento entre orígenes no hay SharedArrayBuffer: un hilo basta.
    ort.env.wasm.numThreads = 1
    ort.env.logLevel = "error"
    return ort
  })
  return loading
}

/** Abre un modelo .onnx de /public. */
export async function loadModel(url: string) {
  const ort = await loadOrt()
  return ort.InferenceSession.create(url, { executionProviders: ["wasm"] })
}
