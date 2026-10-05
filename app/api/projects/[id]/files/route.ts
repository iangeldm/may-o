import { uploadProjectFile } from "@/features/projects/actions/upload-project-file"
import { getProfile } from "@/libs/profile"

// La lectura del documento (texto y embeddings) sigue después de responder.
export const maxDuration = 60

/**
 * Sube un documento a un proyecto desde la app (móvil y escritorio): el mismo
 * `uploadProjectFile` que usa la web, con el archivo en `file` (multipart).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const profile = await getProfile()
  if (!profile) return new Response("Inicia sesión.", { status: 401 })

  const { id } = await params
  const formData = await request.formData()
  const result = await uploadProjectFile(id, formData)
  return Response.json(result, { status: result.error ? 400 : 200 })
}
