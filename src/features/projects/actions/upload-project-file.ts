"use server"

import { revalidatePath } from "next/cache"
import { after } from "next/server"
import { SITE } from "@/config/site"
import { getProviderCredentials } from "@/libs/ai/server/credentials"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import { documentKind, storageType } from "../libs/file-types"
import { processProjectFile } from "../libs/process-file"

const { filesPerProject, fileSizeMb } = SITE.limits.projects

/**
 * Sube un documento al proyecto. Responde en cuanto el archivo está en
 * Storage; la lectura (texto, trozos, embeddings) sigue después.
 */
export async function uploadProjectFile(
  projectId: string,
  formData: FormData
): Promise<ActionResult> {
  const file = formData.get("file")
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Elige un archivo." }
  }
  if (!documentKind(file.name)) {
    return { error: `“${file.name}” no es PDF ni texto.` }
  }
  if (file.size > fileSizeMb * 1024 * 1024) {
    return { error: `“${file.name}” pesa más de ${fileSizeMb} MB.` }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { count } = await supabase
    .from("project_files")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId)
  if ((count ?? 0) >= filesPerProject) {
    return {
      error: `Un proyecto puede tener hasta ${filesPerProject} documentos.`
    }
  }

  const fileId = crypto.randomUUID()
  const safeName = file.name.replace(/[^\w.-]/g, "_")
  const storagePath = `${user.id}/${projectId}/${fileId}-${safeName}`

  const { error: uploadError } = await supabase.storage
    .from(SITE.storage.projectFilesBucket)
    .upload(storagePath, file, { contentType: storageType(file.name) })
  if (uploadError) return { error: `No pudimos subir “${file.name}”.` }

  const { error } = await supabase.from("project_files").insert({
    id: fileId,
    project_id: projectId,
    name: file.name,
    mime: storageType(file.name),
    size: file.size,
    storage_path: storagePath
  })
  if (error) return { error: SAVE_ERROR }

  const credentials = await getProviderCredentials()
  after(() =>
    processProjectFile({
      supabase,
      userId: user.id,
      projectId,
      fileId,
      fileName: file.name,
      storagePath,
      credentials
    })
  )

  revalidatePath(SITE.routes.projects, "layout")
  return {}
}
