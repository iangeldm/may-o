"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { ALL_SCOPE, PAID_PROVIDERS } from "@/libs/ai/spend"
import { formatCost } from "@/libs/format"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"

const { maxAmount } = SITE.limits.spend

/** Crea o cambia un límite de gasto mensual: el total o el de un proveedor. */
export async function saveSpendLimit(
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const scope = String(formData.get("scope") ?? "")
  const raw = String(formData.get("amount") ?? "").trim()
  const amount = Number(raw.replace(",", "."))
  const fields = { scope, amount: raw }

  const validScope =
    scope === ALL_SCOPE || PAID_PROVIDERS.some((item) => item.id === scope)
  if (!validScope) return { error: "Elige a qué aplica el límite.", fields }
  if (!Number.isFinite(amount) || amount <= 0 || amount > maxAmount) {
    return {
      error: `Escribe un monto entre $0.01 y ${formatCost(maxAmount)}.`,
      fields
    }
  }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  const { error } = await supabase.from("spend_limits").upsert(
    {
      user_id: user.id,
      scope,
      amount: Math.round(amount * 100) / 100,
      updated_at: new Date().toISOString()
    },
    { onConflict: "user_id,scope" }
  )
  if (error) return { error: SAVE_ERROR, fields }

  revalidatePath(SITE.routes.chat, "layout")
  return { message: "Límite guardado." }
}
