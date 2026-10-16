/*
 * Lo que la voz local necesita y no va en git:
 *
 * 1. onnxruntime-web (el motor de la palabra de activación y del detector de
 *    voz) en public/ort/: la página lo carga en tiempo de ejecución, sin pasar
 *    por el bundler.
 * 2. whisper.cpp (whisper-server y sus bibliotecas) en vendor/whisper/:
 *    Electron lo arranca para transcribir sin internet. electron-builder lo
 *    copia a resources/whisper. El modelo (ggml-*.bin) no va aquí: se descarga
 *    la primera vez a la carpeta de datos del usuario (electron/whisper.ts).
 *    - Windows: el .zip oficial (whisper-server.exe y sus DLL).
 *    - Linux: el .tar.gz oficial de Ubuntu x64 (whisper-server y sus .so).
 *    - macOS: no hay binario oficial del servidor: se compila del código
 *      fuente con cmake (estático y con Metal). Sin cmake avisa y sigue: la app
 *      funciona, pero sin voz local.
 * 3. Piper (piper y sus bibliotecas, más espeak-ng-data) en vendor/piper/:
 *    Electron lo arranca para leer en voz alta sin internet. electron-builder
 *    lo copia a resources/piper. Las voces (.onnx) se descargan la primera vez
 *    que se eligen (electron/piper.ts). Solo Windows y Linux x64: la versión
 *    de macOS publicada es x86_64 y le faltan sus .dylib.
 *
 * Uso: node scripts/prepare-voice.mjs (lo corren `pnpm dev` y `pnpm build`).
 */
import { spawnSync } from "node:child_process"
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync
} from "node:fs"
import path from "node:path"

// La versión de whisper.cpp probada con May-O (cambiarla aquí la vuelve a bajar).
const WHISPER_BUILD = "b5454"
const WHISPER_RELEASE = `https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_BUILD}`
const WHISPER_SOURCES = {
  win32: `${WHISPER_RELEASE}/whisper-bin-x64.zip`,
  linux: `${WHISPER_RELEASE}/whisper-bin-ubuntu-x64.tar.gz`,
  darwin: `https://github.com/ggml-org/whisper.cpp/archive/refs/tags/${WHISPER_BUILD}.tar.gz`
}
// La versión de Piper probada con May-O (la última: el proyecto está archivado).
const PIPER_BUILD = "2023.11.14-2"
const PIPER_RELEASE = `https://github.com/rhasspy/piper/releases/download/${PIPER_BUILD}`
const PIPER_SOURCES = {
  win32: `${PIPER_RELEASE}/piper_windows_amd64.zip`,
  linux: `${PIPER_RELEASE}/piper_linux_x86_64.tar.gz`
}
const ORT_FILES = [
  "ort.wasm.min.mjs",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm"
]

const root = process.cwd()

copyOnnxRuntime()
await prepareWhisper()
await preparePiper()

function copyOnnxRuntime() {
  const dist = path.join(findPackage("onnxruntime-web"), "dist")
  const to = path.join(root, "public", "ort")
  mkdirSync(to, { recursive: true })
  for (const file of ORT_FILES) {
    copyFileSync(path.join(dist, file), path.join(to, file))
  }
  console.log("onnxruntime-web listo en public/ort/.")
}

/** La carpeta de un paquete: en el monorepo suele estar en el node_modules de la raíz. */
function findPackage(name) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name)
    if (existsSync(candidate)) return candidate
    if (path.dirname(dir) === dir) throw new Error(`No encontré ${name}.`)
  }
}

async function prepareWhisper() {
  const source = WHISPER_SOURCES[process.platform]
  if (!source) {
    console.log(`whisper.cpp: ${process.platform} no tiene voz local.`)
    return
  }
  const dir = path.join(root, "vendor", "whisper")
  const stamp = path.join(dir, `${WHISPER_BUILD}.txt`)
  if (existsSync(stamp)) return

  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const work = path.join(root, "vendor", "whisper-work")
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })

  console.log(`Descargando whisper.cpp ${WHISPER_BUILD}…`)
  const response = await fetch(source)
  if (!response.ok) throw new Error(`whisper.cpp: HTTP ${response.status}`)
  const archive = path.join(work, path.basename(new URL(source).pathname))
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()))
  extract(archive, work)

  const ready =
    process.platform === "win32"
      ? copyWindows(work, dir)
      : process.platform === "linux"
        ? copyLinux(work, dir)
        : buildMac(work, dir)
  rmSync(work, { recursive: true, force: true })
  if (!ready) return
  writeFileSync(stamp, source)
  console.log("whisper.cpp listo en vendor/whisper/.")
}

async function preparePiper() {
  const source = PIPER_SOURCES[process.platform]
  if (!source || process.arch !== "x64") {
    console.log(
      `Piper: ${process.platform} ${process.arch} no tiene voz local.`
    )
    return
  }
  const dir = path.join(root, "vendor", "piper")
  const stamp = path.join(dir, `${PIPER_BUILD}.txt`)
  if (existsSync(stamp)) return

  rmSync(dir, { recursive: true, force: true })
  const work = path.join(root, "vendor", "piper-work")
  rmSync(work, { recursive: true, force: true })
  mkdirSync(work, { recursive: true })

  console.log(`Descargando Piper ${PIPER_BUILD}…`)
  const response = await fetch(source)
  if (!response.ok) throw new Error(`Piper: HTTP ${response.status}`)
  const archive = path.join(work, path.basename(new URL(source).pathname))
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()))
  extract(archive, work)

  // Todo menos los archivos para compilar; los enlaces simbólicos de Linux
  // (libespeak-ng.so.1 → …) se copian como archivos.
  cpSync(path.join(work, "piper"), dir, {
    recursive: true,
    dereference: true,
    filter: (file) => !/[\\/]pkgconfig([\\/]|$)/.test(file)
  })
  if (process.platform === "linux") chmodSync(path.join(dir, "piper"), 0o755)
  rmSync(work, { recursive: true, force: true })
  writeFileSync(stamp, source)
  console.log("Piper listo en vendor/piper/.")
}

/** Descomprime con tar (el de Windows 10+ abre .zip; el de Git Bash no). */
function extract(archive, into) {
  const tar =
    process.platform === "win32"
      ? path.join(process.env.SystemRoot ?? "C:\Windows", "System32", "tar.exe")
      : "tar"
  const result = spawnSync(tar, ["-xf", archive, "-C", into], {
    stdio: "inherit"
  })
  if (result.status !== 0) throw new Error(`No se pudo descomprimir ${archive}`)
}

/** Solo el servidor y sus DLL (el zip trae decenas de ejemplos y pruebas). */
function copyWindows(work, dir) {
  const release = path.join(work, "Release")
  for (const file of readdirSync(release)) {
    if (file === "whisper-server.exe" || file.endsWith(".dll")) {
      copyFileSync(path.join(release, file), path.join(dir, file))
    }
  }
  return true
}

/**
 * El servidor y las .so que carga (busca en $ORIGIN), más libgomp. Los enlaces simbólicos
 * se copian como archivos con el nombre que pide el binario (libwhisper.so.1…)
 * porque el empaquetado no siempre los conserva.
 */
function copyLinux(work, dir) {
  const bin = path.join(work, "whisper-bin-ubuntu-x64")
  const wanted = [
    "whisper-server",
    "libwhisper.so.1",
    "libggml.so.0",
    "libggml-base.so.0",
    ...readdirSync(bin).filter((file) => /^libggml-cpu-.+\.so$/.test(file))
  ]
  for (const file of wanted) {
    copyFileSync(path.join(bin, file), path.join(dir, file))
    chmodSync(path.join(dir, file), 0o755)
  }
  // ggml usa OpenMP (libgomp), que no todas las distros traen instalado: va
  // al lado del servidor (también lo encuentra por $ORIGIN).
  const gomp = [
    "/usr/lib/x86_64-linux-gnu/libgomp.so.1",
    "/usr/lib64/libgomp.so.1",
    "/usr/lib/libgomp.so.1"
  ].find((file) => existsSync(file))
  if (gomp) copyFileSync(gomp, path.join(dir, "libgomp.so.1"))
  else console.warn("whisper.cpp: falta libgomp.so.1 (apt install libgomp1).")
  return true
}

/**
 * Compila whisper-server para Apple Silicon: estático (un solo binario, sin
 * .dylib que firmar aparte) y con Metal incrustado (usa la GPU del Mac).
 */
function buildMac(work, dir) {
  if (spawnSync("cmake", ["--version"]).status !== 0) {
    console.warn(
      "whisper.cpp: falta cmake (brew install cmake); la app queda sin voz local."
    )
    return false
  }
  const src = path.join(work, `whisper.cpp-${WHISPER_BUILD}`)
  const build = path.join(src, "build")
  const run = (args) => {
    const result = spawnSync("cmake", args, { stdio: "inherit" })
    if (result.status !== 0) throw new Error("whisper.cpp: no compiló")
  }
  run([
    "-S",
    src,
    "-B",
    build,
    "-DCMAKE_BUILD_TYPE=Release",
    "-DCMAKE_OSX_ARCHITECTURES=arm64",
    "-DCMAKE_OSX_DEPLOYMENT_TARGET=12.0",
    "-DBUILD_SHARED_LIBS=OFF",
    "-DGGML_NATIVE=OFF",
    "-DGGML_METAL=ON",
    "-DGGML_METAL_EMBED_LIBRARY=ON",
    "-DWHISPER_BUILD_EXAMPLES=ON",
    "-DWHISPER_BUILD_TESTS=OFF",
    "-DWHISPER_SDL2=OFF"
  ])
  run([
    "--build",
    build,
    "--config",
    "Release",
    "--target",
    "whisper-server",
    "-j"
  ])
  const server = path.join(dir, "whisper-server")
  copyFileSync(path.join(build, "bin", "whisper-server"), server)
  chmodSync(server, 0o755)
  return true
}
