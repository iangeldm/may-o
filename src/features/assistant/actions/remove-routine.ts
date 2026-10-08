"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { api, apiError } from "@/libs/api/server"
import type { ActionResult } from "@/types/action-result"

/** Borra una rutina de voz. */
export async function removeRoutine(id: string): Promise<ActionResult> {
  const result = await api
    .delete<ActionResult>(`/routines/${id}`)
    .catch(apiError)
  revalidatePath(SITE.routes.pulse)
  return result
}
