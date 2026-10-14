import { isValidId, workStore, workUser } from "@/features/work/server"

/*
 * Encaminar: lo que la persona escribe o dice mientras el agente trabaja.
 * POST lo deja en la cola de la conversación (el motor lo entrega en el
 * siguiente paso); DELETE devuelve y borra lo que no alcanzó a entregarse
 * (la respuesta terminó antes), para mandarlo como mensaje normal.
 */

export async function POST(request: Request) {
  const userId = await workUser()
  if (!userId) return new Response("Inicia sesión.", { status: 401 })
  const body = (await request.json().catch(() => ({}))) as {
    id?: unknown
    text?: unknown
  }
  const text = typeof body.text === "string" ? body.text.trim() : ""
  if (!isValidId(body.id) || !text) {
    return new Response("Mensaje no válido.", { status: 400 })
  }
  workStore(userId).pushSteer(body.id, text.slice(0, 4000))
  return Response.json({ ok: true })
}

export async function DELETE(request: Request) {
  const userId = await workUser()
  if (!userId) return new Response("Inicia sesión.", { status: 401 })
  const id = new URL(request.url).searchParams.get("id")
  if (!isValidId(id))
    return new Response("Conversación no válida.", { status: 400 })
  const pending = workStore(userId)
    .takeSteer(id)
    .filter((text) => !text.startsWith("<resultado_subagente"))
  return Response.json({ pending })
}
