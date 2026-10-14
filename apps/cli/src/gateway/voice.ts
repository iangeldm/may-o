/*
 * Notas de voz → texto con Whisper, con la clave de la persona (OpenAI o
 * Groq; Groq es más barato y rápido). Sin ninguna de las dos, no hay voz.
 */

const ENGINES = [
  {
    provider: "groq",
    url: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3-turbo"
  },
  {
    provider: "openai",
    url: "https://api.openai.com/v1/audio/transcriptions",
    model: "whisper-1"
  }
]

export type Transcriber = (
  audio: Buffer,
  fileName: string,
  key: (provider: string) => Promise<string | null>
) => Promise<string>

export const transcribe: Transcriber = async (audio, fileName, key) => {
  for (const engine of ENGINES) {
    const apiKey = await key(engine.provider)
    if (!apiKey) continue
    const form = new FormData()
    form.append("file", new Blob([new Uint8Array(audio)]), fileName)
    form.append("model", engine.model)
    form.append("language", "es")
    const response = await fetch(engine.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(120_000)
    })
    const data = (await response.json().catch(() => ({}))) as {
      text?: string
      error?: { message?: string }
    }
    if (!response.ok) {
      throw new Error(
        `No pude transcribir la nota de voz: ${data.error?.message ?? response.status}`
      )
    }
    return (data.text ?? "").trim()
  }
  throw new Error(
    "Para las notas de voz guarda una clave de Groq u OpenAI (PUT /v1/keys/groq)."
  )
}
