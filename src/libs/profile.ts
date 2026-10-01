import { cache } from "react"
import "server-only"
import type { Effort } from "@/libs/ai/efforts"
import type { ProviderId } from "@/libs/ai/providers"
import { getSession } from "@/libs/supabase/session"
import type { Profile } from "@/types/profile"

// `cache`: una sola consulta por petición aunque varios lo pidan.
const loadProfile = cache(async (): Promise<Profile | null> => {
  const { supabase, user } = await getSession()
  if (!user) return null

  const [{ data: profile }, { data: keys }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("provider_keys")
      .select("provider, api_key, base_url")
      .eq("user_id", user.id)
  ])
  if (!profile) return null

  return {
    id: user.id,
    email: user.email ?? "",
    fullName: profile.full_name,
    username: profile.username,
    nickname: profile.nickname,
    occupation: profile.occupation,
    about: profile.about,
    systemPrompt: profile.system_prompt,
    memory: profile.memory,
    memoryEnabled: profile.memory_enabled,
    memoryUpdatedAt: profile.memory_updated_at,
    defaultModel: profile.default_model,
    defaultEffort: profile.default_effort as Effort,
    showPaidModels: profile.show_paid_models,
    hiddenModels: profile.hidden_models,
    hideModelsInBattle: profile.hide_models_in_battle,
    isAdmin: profile.role === "admin",
    providers: (keys ?? []).map((key) => ({
      id: key.provider as ProviderId,
      keyHint: key.api_key.slice(-4),
      baseUrl: key.base_url
    }))
  }
})

/** El perfil de quien tiene la sesión (sin claves), o `null`. */
export async function getProfile(): Promise<Profile | null> {
  return loadProfile()
}
