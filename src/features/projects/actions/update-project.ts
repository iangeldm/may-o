"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { nameLength, descriptionLength, instructionsLength } =
  SITE.limits.projects

/**
 * Guarda los campos del proyecto que trae el formulario (`.bind(null,
 * projectId)`): el diálogo "Editar" manda nombre y descripción; la tarjeta
 * de instrucciones, solo las instrucciones.
 */
export async function updateProject(
  projectId: string,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const changes: {
    name?: string
    description?: string
    instructions?: string
  } = {}
  for (const key of ["name", "description", "instructions"] as const) {
    if (formData.has(key)) changes[key] = String(formData.get(key)).trim()
  }
  const fields = changes as Record<string, string>

  if (changes.name === "") {
    return { error: "Ponle un nombre al proyecto.", fields }
  }
  if (
    tooLong(changes.name, nameLength) ||
    tooLong(changes.description, descriptionLength)
  ) {
    return { error: "El nombre o la descripción son demasiado largos.", fields }
  }
  if (tooLong(changes.instructions, instructionsLength)) {
    return {
      error: `Las instrucciones pueden tener hasta ${instructionsLength} caracteres.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const { error } = await supabase
    .from("projects")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", projectId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR, fields }

  revalidatePath(SITE.routes.projects, "layout")
  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Guardado.", fields }
}

/** Un campo que no vino no cuenta como largo. */
function tooLong(value: string | undefined, max: number): boolean {
  return (value ?? "").length > max
}
