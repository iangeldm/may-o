/*
 * Lo que la voz local necesita y no va en git:
 *
 * 1. onnxruntime-web (el motor de la palabra de activación y del detector de
 *    voz) en public/ort/: la página lo carga en tiempo de ejecución, sin pasar
 *    por el bundler.
 * 2. whisper.cpp (whisper-server.exe y sus DLL) en vendor/whisper/: Electron lo
 *    arranca para transcribir sin internet. electron-builder lo copia a
 *    resources/whisper. El modelo (ggml-*.bin) no va aquí: se descarga la
 *    primera vez a la carpeta de datos del usuario (electron/whisper.ts).
 *
 * Uso: node scripts/prepare-voice.mjs (lo corren `pnpm dev` y `pnpm build`).
 */
import { spawnSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs"
import path from "node:path"

// La versión de whisper.cpp probada con May-O (cambiarla aquí la vuelve a bajar).
const WHISPER_BUILD = "b5454"
const WHISPER_ZIP = `https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_BUILD}/whisper-bin-x64.zip`
const ORT_FILES = [
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm"
]

const root = process.cwd()

copyOnnxRuntime()
if (process.platform === "win32") await fetchWhisper()
else console.log("whisper.cpp: solo se descarga en Windows por ahora.")

function copyOnnxRuntime() {
  const from = path.join(root, "node_modules", "onnxruntime-web", "dist")
  const to = path.join(root, "public", "ort")
  mkdirSync(to, { recursive: true })
  for (const file of ORT_FILES) {
    copyFileSync(path.join(from, file), path.join(to, file))
  }
  console.log("onnxruntime-web listo en public/ort/.")
}

async function fetchWhisper() {
  const dir = path.join(root, "vendor", "whisper")
  const stamp = path.join(dir, `${WHISPER_BUILD}.txt`)
  if (existsSync(stamp)) return

  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  console.log(`Descargando whisper.cpp ${WHISPER_BUILD}…`)
  const response = await fetch(WHISPER_ZIP)
  if (!response.ok) throw new Error(`whisper.cpp: HTTP ${response.status}`)
  const zip = path.join(dir, "whisper.zip")
  writeFileSync(zip, Buffer.from(await response.arrayBuffer()))

  // El tar de Windows 10+ abre .zip (el de Git Bash no: va con ruta completa).
  const windows = process.env.SystemRoot ?? "C:\\Windows"
  const tar = path.join(windows, "System32", "tar.exe")
  const unzip = path.join(dir, "unzip")
  mkdirSync(unzip)
  const result = spawnSync(tar, ["-xf", zip, "-C", unzip], {
    stdio: "inherit"
  })
  if (result.status !== 0)
    throw new Error("whisper.cpp: no se pudo descomprimir")

  // Solo el servidor y sus DLL (el zip trae decenas de ejemplos y pruebas).
  const release = path.join(unzip, "Release")
  for (const file of readdirSync(release)) {
    if (file === "whisper-server.exe" || file.endsWith(".dll")) {
      copyFileSync(path.join(release, file), path.join(dir, file))
    }
  }
  rmSync(unzip, { recursive: true, force: true })
  rmSync(zip, { force: true })
  writeFileSync(stamp, WHISPER_ZIP)
  console.log("whisper.cpp listo en vendor/whisper/.")
}
