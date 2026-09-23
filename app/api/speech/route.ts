import { getProfile } from "@/features/user/actions/get-profile"
import { getProviderCredentials } from "@/features/user/libs/provider-credentials"
import {
  speechErrorMessage,
  synthesize
} from "@/features/voice/libs/cloud-voices"

/**
 * Convierte texto en audio mp3 con una voz de la nube ("openai:nova").
 * El id de la voz va en la URL del proveedor: solo letras, números, _ y -.
 */
export async function POST(request: Request) {
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para usar las voces.", { status: 401 })
  }

  const { voice, text }: { voice?: string; text?: string } =
    await request.json()
  const [provider, voiceId] = (voice ?? "").split(":")
  if (!voiceId || !/^[A-Za-z0-9_-]+$/.test(voiceId) || !text?.trim()) {
    return new Response("Falta la voz o el texto.", { status: 400 })
  }

  const credentials = await getProviderCredentials()
  const credential = credentials.find(
    (item) =>
      item.provider === provider &&
      (provider === "openai" || provider === "elevenlabs")
  )
  if (!credential) {
    return new Response("Conecta la clave de ese proveedor de voces.", {
      status: 400
    })
  }

  const audio = await synthesize(credential, voiceId, text)
  if (!audio.ok || !audio.body) {
    return new Response(speechErrorMessage(audio.status), { status: 502 })
  }

  return new Response(audio.body, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" }
  })
}
