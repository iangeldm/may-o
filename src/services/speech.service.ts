import { HttpError } from "@/libs/errors/http-error"
import {
  VOICE_PROVIDERS,
  speechErrorMessage,
  synthesize
} from "@/libs/voice/cloud-voices"
import { BaseService } from "./base.service"
import { CredentialService } from "./credential.service"

/** Leer un texto en voz alta con una voz de la nube (OpenAI o ElevenLabs). */
export class SpeechService extends BaseService {
  /** El mp3 tal cual llega del proveedor, en streaming. */
  async speak(
    voice: string,
    text: string,
    signal: AbortSignal
  ): Promise<ReadableStream<Uint8Array>> {
    // 1. La clave de ese proveedor de voces.
    const [provider, voiceId] = voice.split(":")
    const credentials = await new CredentialService(this.auth).list()
    const credential = credentials.find(
      (item) =>
        item.provider === provider &&
        (VOICE_PROVIDERS as readonly string[]).includes(provider)
    )
    if (!credential) {
      throw HttpError.badRequest("Conecta la clave de ese proveedor de voces.")
    }

    // 2. El audio.
    const audio = await synthesize(credential, voiceId, text, signal)
    if (!audio.ok || !audio.body) {
      throw HttpError.badGateway(speechErrorMessage(audio.status))
    }
    return audio.body
  }
}
