import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"

/*
 * Voces de la nube: OpenAI y ElevenLabs. Id de una voz: "<proveedor>:<voz>".
 * Copia de may-o-desktop/src/features/voice/libs/cloud-voices.ts.
 */

/** Una voz que se puede elegir (la lista de Configuración → Voz). */
export interface VoiceOption {
  id: string
  name: string
  provider: "openai" | "elevenlabs"
  description: string
  previewUrl?: string
}

// Voces de gpt-4o-mini-tts (OpenAI no tiene API que las liste).
const OPENAI_VOICES = [
  ["alloy", "Neutral y clara"],
  ["ash", "Grave y cálida"],
  ["ballad", "Suave y expresiva"],
  ["coral", "Cálida y amable"],
  ["echo", "Tranquila"],
  ["fable", "Narradora"],
  ["nova", "Joven y animada"],
  ["onyx", "Profunda"],
  ["sage", "Serena"],
  ["shimmer", "Brillante"],
  ["verse", "Versátil"]
]

const MAX_SPEECH_CHARS = SITE.voice.maxSpeechChars

/** Los proveedores que tienen voces. */
export const VOICE_PROVIDERS = ["openai", "elevenlabs"] as const

/** Las voces de OpenAI y ElevenLabs que permiten las claves de la persona. */
export async function listCloudVoices(
  credentials: ProviderCredential[]
): Promise<VoiceOption[]> {
  const voices: VoiceOption[] = []

  if (credentials.some((item) => item.provider === "openai")) {
    for (const [id, description] of OPENAI_VOICES) {
      voices.push({
        id: `openai:${id}`,
        name: id.charAt(0).toUpperCase() + id.slice(1),
        provider: "openai",
        description
      })
    }
  }

  const elevenlabs = credentials.find((item) => item.provider === "elevenlabs")
  if (elevenlabs) {
    voices.push(...(await listElevenLabsVoices(elevenlabs.apiKey)))
  }

  return voices
}

interface ElevenLabsVoice {
  voice_id: string
  name: string
  preview_url?: string
  labels?: Record<string, string>
}

async function listElevenLabsVoices(apiKey: string): Promise<VoiceOption[]> {
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/voices", {
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(SITE.ai.modelsTimeoutMs)
    })
    if (!response.ok) return []

    const { voices } = (await response.json()) as { voices: ElevenLabsVoice[] }
    return voices.map((voice) => ({
      id: `elevenlabs:${voice.voice_id}`,
      name: voice.name,
      provider: "elevenlabs" as const,
      description: [
        voice.labels?.gender,
        voice.labels?.accent,
        voice.labels?.age
      ]
        .filter(Boolean)
        .join(" · "),
      previewUrl: voice.preview_url
    }))
  } catch {
    return []
  }
}

/** Texto → audio mp3. Devuelve la respuesta del proveedor tal cual, en streaming. */
export function synthesize(
  credential: ProviderCredential,
  voice: string,
  text: string,
  signal?: AbortSignal
): Promise<Response> {
  const input = text.slice(0, MAX_SPEECH_CHARS)

  if (credential.provider === "openai") {
    return fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credential.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        voice,
        input,
        response_format: "mp3",
        instructions:
          "Habla en el idioma del texto, con un tono natural y cercano."
      }),
      signal
    })
  }

  return fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
    {
      method: "POST",
      headers: {
        "xi-api-key": credential.apiKey,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ text: input, model_id: "eleven_multilingual_v2" }),
      signal
    }
  )
}

export function speechErrorMessage(status: number): string {
  if (status === 401) return "La clave del proveedor de voces no es válida."
  if (status === 402 || status === 429) {
    return "Tu cuenta de voces no tiene saldo o llegó a su límite."
  }
  return "No se pudo generar la voz."
}
