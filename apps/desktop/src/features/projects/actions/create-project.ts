"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Crea un proyecto y abre su página. */
export async function createProject(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const result = await api
    .post<ActionResult & { id?: string }>(
      "/projects",
      Object.fromEntries(formData)
    )
    .catch(apiError)
  if (!("id" in result) || !result.id) return result

  revalidatePath(SITE.routes.projects, "layout")
  redirect(`${SITE.routes.projects}/${result.id}`)
}
