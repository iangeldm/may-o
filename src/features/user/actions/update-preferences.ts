"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { nicknameMaxLength, occupationMaxLength, textMaxLength } =
  SITE.limits.personalization

/** Guarda Personalización: sobre ti, instrucciones, modelo y esfuerzo por defecto. */
export async function updatePreferences(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const systemPrompt = String(formData.get("systemPrompt") ?? "").trim()
  const nickname = String(formData.get("nickname") ?? "").trim()
  const occupation = String(formData.get("occupation") ?? "").trim()
  const about = String(formData.get("about") ?? "").trim()
  const defaultModel = String(formData.get("defaultModel") ?? "")
  const defaultEffort = String(formData.get("defaultEffort") ?? "") as Effort

  if (
    nickname.length > nicknameMaxLength ||
    occupation.length > occupationMaxLength
  ) {
    return { error: "El nombre o la ocupación son demasiado largos." }
  }
  if (systemPrompt.length > textMaxLength || about.length > textMaxLength) {
    return {
      error: `Las instrucciones pueden tener hasta ${textMaxLength} caracteres.`
    }
  }
  if (!defaultModel || !EFFORTS.some((item) => item.value === defaultEffort)) {
    return { error: "Elige un modelo y un esfuerzo." }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase
    .from("profiles")
    .update({
      nickname,
      occupation,
      about,
      system_prompt: systemPrompt,
      default_model: defaultModel,
      default_effort: defaultEffort,
      updated_at: new Date().toISOString()
    })
    .eq("id", user.id)
  if (error) return { error: SAVE_ERROR }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Preferencias guardadas." }
}
