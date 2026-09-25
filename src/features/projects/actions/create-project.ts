"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { nameLength, descriptionLength } = SITE.limits.projects

/** Crea un proyecto y abre su página. */
export async function createProject(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim()
  const description = String(formData.get("description") ?? "").trim()
  const fields = { name, description }

  if (!name) return { error: "Ponle un nombre al proyecto.", fields }
  if (name.length > nameLength || description.length > descriptionLength) {
    return { error: "El nombre o la descripción son demasiado largos.", fields }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { data, error } = await supabase
    .from("projects")
    .insert({ name, description })
    .select("id")
    .single()
  if (error) return { error: SAVE_ERROR, fields }

  revalidatePath(SITE.routes.projects, "layout")
  redirect(`${SITE.routes.projects}/${data.id}`)
}
