"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

/** Borra un documento del proyecto (sus trozos se borran en cascada). */
export async function deleteProjectFile(fileId: string): Promise<ActionResult> {
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { data: file } = await supabase
    .from("project_files")
    .select("storage_path")
    .eq("id", fileId)
    .eq("user_id", user.id)
    .maybeSingle()
  if (!file) return { error: "Ese documento ya no existe." }

  await supabase.storage
    .from(SITE.storage.projectFilesBucket)
    .remove([file.storage_path])

  const { error } = await supabase
    .from("project_files")
    .delete()
    .eq("id", fileId)
    .eq("user_id", user.id)
  if (error) return { error: "No pudimos borrar el documento." }

  revalidatePath(SITE.routes.projects, "layout")
  return {}
}
