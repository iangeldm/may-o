import { getModels } from "@/features/chat/actions/get-models"
import { getProfile } from "@/libs/profile"

// La lista de modelos para la app (móvil y escritorio). La web usa la action.
export const dynamic = "force-dynamic"

/** Los modelos de todas las claves de quien llama. */
export async function GET() {
  const profile = await getProfile()
  if (!profile) {
    return new Response("Inicia sesión para ver los modelos.", { status: 401 })
  }
  return Response.json(await getModels())
}
