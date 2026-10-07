import type { LanguageModel } from "ai"
import "server-only"
import { SITE } from "@/config/site"
import { rewriteMemory, scheduleAfterAnswer } from "@/libs/ai/server/memory"
import { createClient } from "@/libs/supabase/server"

const { memoryChars } = SITE.limits.projects

/** Reescribe la memoria del proyecto después de responder (si toca). */
export function scheduleProjectMemory(
  projectId: string,
  model: LanguageModel,
  signal: AbortSignal
) {
  return scheduleAfterAnswer(signal, async (transcript) => {
    const supabase = await createClient()
    const { data: project } = await supabase
      .from("projects")
      .select("memory")
      .eq("id", projectId)
      .maybeSingle()
    if (!project) return

    const memory = await rewriteMemory(
      model,
      "project",
      project.memory,
      transcript,
      memoryChars
    )
    if (!memory) return

    await supabase
      .from("projects")
      .update({ memory, memory_updated_at: new Date().toISOString() })
      .eq("id", projectId)
  })
}
