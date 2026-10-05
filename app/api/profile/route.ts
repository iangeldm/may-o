import { getProfile } from "@/libs/profile"

// El perfil para la app (móvil y escritorio): sin claves, solo sus últimos 4.
export const dynamic = "force-dynamic"

export async function GET() {
  const profile = await getProfile()
  if (!profile) return new Response("Inicia sesión.", { status: 401 })
  return Response.json(profile)
}
