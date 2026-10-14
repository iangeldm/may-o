import { isRemoteId, remoteFetch } from "@/features/remote/server"

/*
 * Encaminar en tu servidor: lo que escribes mientras su agente trabaja le
 * llega en su siguiente paso (POST /v1/threads/:id/steer). El servidor no
 * devuelve lo que no alcanzó a entregar, así que DELETE no tiene nada.
 */

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    text?: unknown
  }
  const text = typeof body.text === "string" ? body.text.trim() : ""
  if (!isRemoteId(body.id) || !text) {
    return new Response("Mensaje no válido.", { status: 400 })
  }
  try {
    await remoteFetch(`/v1/threads/${body.id}/steer`, {
      method: "POST",
      body: JSON.stringify({ text: text.slice(0, 4000) })
    })
  } catch (error) {
    return new Response((error as Error).message, { status: 502 })
  }
  return Response.json({ ok: true })
}

export function DELETE() {
  return Response.json({ pending: [] })
}
