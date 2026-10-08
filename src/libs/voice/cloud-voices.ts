import { SITE } from "@/config/site"
import type { ProviderCredential } from "@/libs/ai/providers"

/*
 * Voces de la nube: OpenAI y ElevenLabs. Id de una voz: "<proveedor>:<voz>".
 * La lista de voces (`getCloudVoices`) sigue en la web por ahora.
 */

const MAX_SPEECH_CHARS = SITE.voice.maxSpeechChars

/** Los proveedores que tienen voces. */
export const VOICE_PROVIDERS = ["openai", "elevenlabs"] as const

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
