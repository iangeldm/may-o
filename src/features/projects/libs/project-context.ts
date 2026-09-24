import "server-only"
import type { ProviderCredential } from "@/libs/ai/providers"
import { createClient } from "@/libs/supabase/server"
import { buildProjectPrompt } from "./project-prompt"
import { searchProject } from "./search-project"

/** Títulos de otras conversaciones que se le cuentan al modelo. */
const SIBLING_CHATS = 15

/**
 * La parte del system prompt de un chat de proyecto: carga el proyecto, sus
 * documentos listos, las otras conversaciones y los trozos que responden al
 * último mensaje. `null` si el proyecto ya no existe.
 */
export async function buildProjectContext(
  projectId: string,
  chatId: string,
  question: string,
  credentials: ProviderCredential[]
): Promise<string | null> {
  const supabase = await createClient()

  const [{ data: project }, { data: files }, { data: chats }, chunks] =
    await Promise.all([
      supabase
        .from("projects")
        .select("name, description, instructions, memory")
        .eq("id", projectId)
        .maybeSingle(),
      supabase
        .from("project_files")
        .select("name")
        .eq("project_id", projectId)
        .eq("status", "ready"),
      supabase
        .from("chats")
        .select("title")
        .eq("project_id", projectId)
        .neq("id", chatId)
        .order("updated_at", { ascending: false })
        .limit(SIBLING_CHATS),
      searchProject(projectId, question, credentials)
    ])
  if (!project) return null

  return buildProjectPrompt({
    ...project,
    fileNames: (files ?? []).map((file) => file.name),
    chatTitles: (chats ?? []).map((chat) => chat.title),
    chunks
  })
}
