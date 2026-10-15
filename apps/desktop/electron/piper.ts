import { type BrowserWindow, app } from "electron"
import { type ChildProcess, spawn } from "node:child_process"
import { createHash } from "node:crypto"
import {
  createReadStream,
  existsSync,
  mkdirSync,
  renameSync,
  rmSync
} from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import {
  type LocalVoice,
  PIPER_VOICES_URL,
  findLocalVoice
} from "../src/features/desktop/libs/local-voices"
import type { TtsStatus } from "../src/features/desktop/types"
import { download } from "./whisper"

/*
 * Voz local con Piper: un proceso con la voz cargada una sola vez lee pedidos
 * por stdin (`--json-input`, una línea JSON por frase) y escribe cada WAV a
 * un archivo; por stdout avisa la ruta cuando termina. Así cada frase tarda
 * lo que tarda el cálculo (~0,3 s en CPU), sin internet y sin claves. La voz
 * (.onnx) se descarga la primera vez a <userData>/models/piper/ y se avisa el
 * avance a las ventanas ("tts:status").
 */

export const PIPER = process.platform === "win32" ? "piper.exe" : "piper"
const DEFAULT_VOICE = "es_MX-claude-high"
// Una frase leída no pasa de esto (el speaker manda trozos de pocas frases).
const MAX_TEXT = 1500
// Lo que puede tardar una frase, contando la carga de la voz.
const LINE_TIMEOUT_MS = 30_000

export interface Piper {
  status: () => TtsStatus
  /** El WAV de `text` con la voz `voice` (descarga y arranca si hace falta). */
  synthesize: (text: string, voice: string) => Promise<Buffer>
  stop: () => void
}

export function createPiper(options: {
  windows: () => BrowserWindow[]
}): Piper {
  let status: TtsStatus = { state: "idle", voice: DEFAULT_VOICE }
  let child: ChildProcess | null = null
  let loaded = ""
  // Una frase a la vez: Piper contesta en orden, una línea por pedido.
  let queue: Promise<unknown> = Promise.resolve()
  let waiting: {
    resolve: (line: string) => void
    reject: (error: Error) => void
  } | null = null
  let count = 0

  function setStatus(next: TtsStatus) {
    status = next
    for (const window of options.windows()) {
      if (!window.isDestroyed()) window.webContents.send("tts:status", next)
    }
  }

  function stopChild() {
    const current = child
    child = null
    loaded = ""
    current?.kill()
    waiting?.reject(new Error("La voz local se detuvo."))
    waiting = null
  }

  async function ensureProcess(voice: LocalVoice) {
    if (child && loaded === voice.id) return child
    stopChild()
    const dir = piperDir()
    if (!existsSync(path.join(dir, PIPER))) {
      throw new Error("Esta versión no trae la voz local.")
    }
    const model = await ensureVoice(voice, (progress) =>
      setStatus({ state: "downloading", voice: voice.id, progress })
    )
    setStatus({ state: "starting", voice: voice.id })
    const current = spawn(
      path.join(dir, PIPER),
      ["--model", model, "--json-input", "--quiet"],
      { cwd: dir, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] }
    )
    child = current
    loaded = voice.id
    let buffer = ""
    current.stdout?.setEncoding("utf8")
    current.stdout?.on("data", (chunk: string) => {
      buffer += chunk
      let end = buffer.indexOf("\n")
      while (end >= 0) {
        const line = buffer.slice(0, end).trim()
        buffer = buffer.slice(end + 1)
        end = buffer.indexOf("\n")
        if (!line) continue
        waiting?.resolve(line)
        waiting = null
      }
    })
    current.on("error", () => {
      if (child === current) stopChild()
    })
    current.on("exit", () => {
      if (child !== current) return
      child = null
      loaded = ""
      waiting?.reject(new Error("La voz local se cerró."))
      waiting = null
      // Se cayó: la próxima frase la vuelve a arrancar.
      setStatus({ state: "idle", voice: voice.id })
    })
    return current
  }

  async function speakOne(text: string, voice: LocalVoice) {
    const engine = await ensureProcess(voice)
    const dir = path.join(app.getPath("userData"), "tts")
    mkdirSync(dir, { recursive: true })
    count += 1
    const file = path.join(dir, `${Date.now()}-${count}.wav`)
    const done = new Promise<string>((resolve, reject) => {
      waiting = { resolve, reject }
    })
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        // Colgada: se reinicia en la próxima frase.
        stopChild()
        reject(new Error("La voz local no respondió."))
      }, LINE_TIMEOUT_MS)
    })
    engine.stdin?.write(`${JSON.stringify({ text, output_file: file })}\n`)
    try {
      await Promise.race([done, timeout])
      if (status.state !== "ready")
        setStatus({ state: "ready", voice: voice.id })
      return await readFile(file)
    } finally {
      clearTimeout(timer)
      rmSync(file, { force: true })
    }
  }

  return {
    status: () => status,
    synthesize(text, voiceId) {
      const voice = findLocalVoice(voiceId)
      if (!voice) return Promise.reject(new Error("Esa voz no existe."))
      const clean = text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT)
      if (!clean) return Promise.reject(new Error("No hay nada que leer."))
      const run = queue.then(() => speakOne(clean, voice))
      queue = run.catch(() => {})
      return run.catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : "No se pudo generar la voz."
        setStatus({ state: "error", voice: voice.id, message })
        throw new Error(message)
      })
    },
    stop: stopChild
  }
}

/** vendor/piper en desarrollo; resources/piper empaquetada. */
export function piperDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "piper")
    : path.join(app.getAppPath(), "vendor", "piper")
}

/** El .onnx de la voz (con su .onnx.json al lado); si no está, lo descarga. */
async function ensureVoice(
  voice: LocalVoice,
  onProgress: (progress: number) => void
) {
  const dir = path.join(app.getPath("userData"), "models", "piper")
  const model = path.join(dir, `${voice.id}.onnx`)
  const config = `${model}.json`
  if (existsSync(model) && existsSync(config)) return model

  mkdirSync(dir, { recursive: true })
  const url = `${PIPER_VOICES_URL}/${voice.path}.onnx`
  if (!existsSync(config)) {
    await download(`${url}.json`, `${config}.part`, () => {})
    renameSync(`${config}.part`, config)
  }
  const partial = `${model}.part`
  await download(url, partial, onProgress)
  if ((await md5(partial)) !== voice.md5) {
    rmSync(partial, { force: true })
    throw new Error("La voz descargada llegó dañada. Prueba otra vez.")
  }
  renameSync(partial, model)
  return model
}

function md5(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("md5")
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")))
  })
}
