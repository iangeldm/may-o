import type { LanguageModel } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { rewriteMemory, scheduleAfterAnswer } from "@/libs/ai/server/memory"
import { getSession } from "@/libs/supabase/session"

const { memoryChars } = SITE.limits.personalization

/** Reescribe lo que la IA recuerda de la persona después de responder (si toca). */
export function scheduleUserMemory(model: LanguageModel, signal: AbortSignal) {
  return scheduleAfterAnswer(signal, async (transcript) => {
    const { supabase, user } = await getSession()
    if (!user) return

    const { data: profile } = await supabase
      .from("profiles")
      .select("memory, memory_enabled")
      .eq("id", user.id)
      .maybeSingle()
    // Si la apagó mientras respondía, no se escribe.
    if (!profile?.memory_enabled) return

    const memory = await rewriteMemory(
      model,
      "person",
      profile.memory,
      transcript,
      memoryChars
    )
    if (!memory) return

    await supabase
      .from("profiles")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", user.id)
  })
}
