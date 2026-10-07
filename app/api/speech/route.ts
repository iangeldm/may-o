import { speechErrorMessage, synthesize } from "@/features/voice/server"
import { getProviderCredentials } from "@/libs/ai/server/credentials"
import { getProfile } from "@/libs/profile"

/** Lee un texto en voz alta con una voz de la nube (OpenAI o ElevenLabs) y devuelve el mp3. */
export async function POST(request: Request) {
  // 1. Quién pide y qué voz.
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para usar las voces.", { status: 401 })
  }

  const { voice, text }: { voice?: string; text?: string } =
    await request.json()
  const [provider, voiceId] = (voice ?? "").split(":")
  // El id de la voz va en la URL del proveedor: solo letras, números, _ y -.
  if (!voiceId || !/^[A-Za-z0-9_-]+$/.test(voiceId) || !text?.trim()) {
    return new Response("Falta la voz o el texto.", { status: 400 })
  }

  // 2. La clave de ese proveedor de voces.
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

  // 3. El audio, tal cual llega del proveedor.
  const audio = await synthesize(credential, voiceId, text)
  if (!audio.ok || !audio.body) {
    return new Response(speechErrorMessage(audio.status), { status: 502 })
  }

  return new Response(audio.body, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" }
  })
}
