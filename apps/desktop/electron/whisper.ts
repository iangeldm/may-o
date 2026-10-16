import { type BrowserWindow, app } from "electron"
import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { SttStatus, WhisperModel } from "../src/features/desktop/types"

/*
 * Transcripción local con whisper.cpp: whisper-server corre en 127.0.0.1 con el
 * modelo cargado una sola vez, así cada frase tarda lo que tarda el cálculo
 * (sin internet y sin claves). El modelo se descarga la primera vez a
 * <userData>/models/ y se avisa el avance a las ventanas ("stt:status").
 */

const HOST = "127.0.0.1"
export const SERVER =
  process.platform === "win32" ? "whisper-server.exe" : "whisper-server"
const MODELS_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main"
/*
 * La versión con CUDA (tarjetas NVIDIA) de la misma compilación que
 * scripts/prepare-voice.mjs: ~285 MB, se descarga solo si la eliges. Medido en
 * una RTX 4050: small 1.8 s → 0.3 s; large-v3-turbo 0.17 s y sin errores.
 */
const GPU_BUILD = "b5454"
const GPU_ZIP = `https://github.com/ggml-org/whisper.cpp/releases/download/${GPU_BUILD}/whisper-bin-win-cuda-12.4.0-x64.zip`

/** Los modelos que se pueden elegir (más grande = entiende mejor, tarda más). */
export const WHISPER_MODELS: Record<WhisperModel, { sizeMb: number }> = {
  "base-q5_1": { sizeMb: 57 },
  "small-q5_1": { sizeMb: 181 },
  "large-v3-turbo-q5_0": { sizeMb: 547 }
}

// Más de un minuto de audio (16 kHz, 16 bits) no es una frase.
const MAX_WAV_BYTES = 16_000 * 2 * 90
// Lo que whisper escribe cuando no hubo voz.
const NOISE = /^\s*[[(].*[\])]\s*$/

interface WhisperOptions {
  /** A quién se le avisa el estado ("stt:status"); nadie, para el de «Mayo». */
  windows: () => BrowserWindow[]
  model: WhisperModel
  /** Hilos de CPU (el de «Mayo» usa menos: sus frases son cortas). */
  threads?: number
  /** Usar la tarjeta gráfica (NVIDIA, CUDA) si se puede. */
  gpu?: () => boolean
}

export interface Whisper {
  status: () => SttStatus
  /** Prepara el modelo y el servidor (descarga si hace falta). */
  warm: () => Promise<void>
  transcribe: (
    wav: ArrayBuffer,
    language: string,
    prompt?: string
  ) => Promise<string>
  setModel: (model: WhisperModel) => void
  /** Cambió el ajuste de la tarjeta gráfica: la próxima frase arranca con él. */
  restart: () => void
  stop: () => void
}

export function createWhisper(options: WhisperOptions): Whisper {
  let model = options.model
  let status: SttStatus = { state: "idle", model }
  let child: ChildProcess | null = null
  let port = 0
  let starting: Promise<void> | null = null

  function setStatus(next: SttStatus) {
    status = next
    for (const window of options.windows()) {
      if (!window.isDestroyed()) window.webContents.send("stt:status", next)
    }
  }

  async function start() {
    const file = await ensureModel(model, (progress) =>
      setStatus({ state: "downloading", model, progress })
    )
    let gpu = false
    let dir = binaryDir()
    if (!existsSync(path.join(dir, SERVER))) {
      throw new Error("Esta versión no trae el motor de voz local.")
    }
    // La versión con CUDA es solo de Windows (en Mac whisper ya usa Metal).
    if (process.platform === "win32" && options.gpu?.()) {
      try {
        dir = await ensureGpuBuild((progress) =>
          setStatus({ state: "downloading", model, progress })
        )
        gpu = true
      } catch {
        // Sin la versión de GPU sigue con la de CPU.
      }
    }
    setStatus({ state: "starting", model })
    try {
      await launch(file, dir)
    } catch (error) {
      if (!gpu) throw error
      // La tarjeta no sirvió (sin controlador, sin memoria): con la CPU.
      stopChild()
      gpu = false
      await launch(file, binaryDir())
    }
    setStatus({ state: "ready", model, gpu })
  }

  async function launch(file: string, dir: string) {
    port = await freePort()
    child = spawn(
      path.join(dir, SERVER),
      [
        "-m",
        file,
        "--host",
        HOST,
        "--port",
        String(port),
        "-t",
        String(
          options.threads ?? Math.max(2, Math.floor(os.cpus().length / 2))
        ),
        "-nt",
        "--suppress-nst"
      ],
      { cwd: dir, windowsHide: true, stdio: "ignore" }
    )
    const current = child
    current.on("exit", () => {
      if (child !== current) return
      child = null
      // Se cayó: la próxima frase lo vuelve a arrancar.
      if (status.state === "ready") setStatus({ state: "idle", model })
    })
    await waitUntilUp(port, current)
  }

  async function warm() {
    if (child && status.state === "ready") return
    starting ??= start()
      .catch((error: unknown) => {
        stopChild()
        setStatus({
          state: "error",
          model,
          message:
            error instanceof Error
              ? error.message
              : "No se pudo preparar la voz."
        })
        throw error
      })
      .finally(() => {
        starting = null
      })
    return starting
  }

  function stopChild() {
    const current = child
    child = null
    current?.kill()
  }

  return {
    status: () => status,
    warm,
    async transcribe(wav, language, prompt) {
      if (wav.byteLength > MAX_WAV_BYTES)
        throw new Error("El audio es muy largo.")
      await warm()
      const form = new FormData()
      form.append("file", new Blob([wav], { type: "audio/wav" }), "audio.wav")
      form.append("language", language || "auto")
      form.append("response_format", "json")
      form.append("temperature", "0")
      const context = audioContext(wav.byteLength)
      if (context) form.append("audio_ctx", String(context))
      if (prompt) form.append("prompt", prompt)
      const response = await fetch(`http://${HOST}:${port}/inference`, {
        method: "POST",
        body: form
      })
      if (!response.ok) throw new Error("No se pudo transcribir el audio.")
      const { text } = (await response.json()) as { text?: string }
      const clean = (text ?? "").replace(/\s+/g, " ").trim()
      return NOISE.test(clean) ? "" : clean
    },
    setModel(next) {
      if (next === model || !(next in WHISPER_MODELS)) return
      model = next
      stopChild()
      setStatus({ state: "idle", model })
    },
    restart() {
      stopChild()
      setStatus({ state: "idle", model })
    },
    stop: stopChild
  }
}

/**
 * whisper procesa siempre 30 s (1500 cuadros) aunque la frase dure 2: con un
 * contexto más corto tarda la mitad. Menos de 512 empieza a repetir y a
 * equivocarse (medido con frases en español: 512 → ~0.87 s, 1500 → ~2 s).
 */
function audioContext(bytes: number) {
  const seconds = (bytes - 44) / (16_000 * 2)
  if (seconds <= 9.5) return 512
  if (seconds <= 19) return 1024
  return 0
}

/** vendor/whisper en desarrollo; resources/whisper empaquetada. */
export function binaryDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "whisper")
    : path.join(app.getAppPath(), "vendor", "whisper")
}

/** El archivo del modelo; si no está, lo descarga (con avance de 0 a 1). */
async function ensureModel(
  model: WhisperModel,
  onProgress: (progress: number) => void
) {
  const dir = path.join(app.getPath("userData"), "models")
  const file = path.join(dir, `ggml-${model}.bin`)
  if (existsSync(file)) return file

  mkdirSync(dir, { recursive: true })
  const partial = `${file}.part`
  await download(`${MODELS_URL}/ggml-${model}.bin`, partial, onProgress)
  renameSync(partial, file)
  return file
}

/** Descarga `url` a `file` avisando el avance (0 a 1); si falla, lo borra. */
export async function download(
  url: string,
  file: string,
  onProgress: (progress: number) => void
) {
  const response = await fetch(url)
  if (!response.ok || !response.body) {
    throw new Error("No se pudo descargar el motor de voz. Revisa tu conexión.")
  }
  const total = Number(response.headers.get("content-length")) || 0
  let done = 0
  let reported = 0
  const body = Readable.fromWeb(response.body as never)
  body.on("data", (chunk: Buffer) => {
    done += chunk.length
    const progress = total ? done / total : 0
    if (progress - reported >= 0.01) {
      reported = progress
      onProgress(progress)
    }
  })
  try {
    await pipeline(body, createWriteStream(file))
  } catch (error) {
    rmSync(file, { force: true })
    throw error
  }
}

/**
 * La versión con CUDA en <userData>/whisper-gpu/<versión> (solo el servidor y
 * sus DLL). Se descarga una vez; el avance va de 0 a 1.
 */
async function ensureGpuBuild(onProgress: (progress: number) => void) {
  const dir = path.join(app.getPath("userData"), "whisper-gpu", GPU_BUILD)
  if (existsSync(path.join(dir, "whisper-server.exe"))) return dir

  const temp = `${dir}.part`
  rmSync(temp, { recursive: true, force: true })
  mkdirSync(temp, { recursive: true })
  const zip = path.join(temp, "whisper.zip")
  await download(GPU_ZIP, zip, onProgress)

  // El tar de Windows 10+ abre .zip.
  const tar = path.join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "tar.exe"
  )
  const unzip = path.join(temp, "unzip")
  mkdirSync(unzip)
  const result = spawnSync(tar, ["-xf", zip, "-C", unzip], {
    windowsHide: true
  })
  if (result.status !== 0) throw new Error("No se pudo descomprimir.")
  const release = path.join(unzip, "Release")
  mkdirSync(dir, { recursive: true })
  for (const file of readdirSync(release)) {
    if (file === "whisper-server.exe" || file.endsWith(".dll")) {
      copyFileSync(path.join(release, file), path.join(dir, file))
    }
  }
  writeFileSync(path.join(dir, `${GPU_BUILD}.txt`), GPU_ZIP)
  rmSync(temp, { recursive: true, force: true })
  return dir
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once("error", reject)
    server.listen(0, HOST, () => {
      const address = server.address()
      server.close(() =>
        typeof address === "object" && address
          ? resolve(address.port)
          : reject(new Error("Sin puerto libre"))
      )
    })
  })
}

/** Espera a que el servidor cargue el modelo (hasta 60 s). */
async function waitUntilUp(port: number, child: ChildProcess) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("El motor de voz se cerró.")
    try {
      const response = await fetch(`http://${HOST}:${port}/health`)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error("El motor de voz no arrancó.")
}
