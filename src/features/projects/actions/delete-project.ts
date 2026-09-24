"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/**
 * Borra un proyecto con sus documentos (los trozos se borran en cascada).
 * Sus conversaciones no se pierden: quedan fuera de todo proyecto.
 */
export async function deleteProject(projectId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const bucket = supabase.storage.from(SITE.storage.projectFilesBucket)
  const folder = `${user.id}/${projectId}`
  const { data: files } = await bucket.list(folder)
  if (files?.length) {
    await bucket.remove(files.map((file) => `${folder}/${file.name}`))
  }

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar el proyecto." }

  revalidatePath(SITE.routes.projects, "layout")
  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
