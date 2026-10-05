import { completeOAuth } from "@/libs/mcp/complete-oauth"

/**
 * La app termina aquí el inicio de sesión de un conector: el servicio volvió a
 * ella con `code` y `state` (ver libs/mcp/app-return.ts).
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    code?: unknown
    state?: unknown
  }
  if (typeof body.code !== "string" || typeof body.state !== "string") {
    return Response.json(
      { error: "No se completó el inicio de sesión." },
      { status: 400 }
    )
  }

  const outcome = await completeOAuth(body.code, body.state)
  if ("signIn" in outcome) {
    return Response.json({ error: "Inicia sesión." }, { status: 401 })
  }
  return Response.json(outcome, { status: "error" in outcome ? 400 : 200 })
}
