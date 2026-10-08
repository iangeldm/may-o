import type { Effort } from "@/libs/ai/efforts"
import { ProfileModel } from "@/models/profile.model"
import { ProviderKeyModel } from "@/models/provider-key.model"
import type { RequestAuth } from "@/types/auth"
import type { Profile } from "@/types/profile"

/**
 * El perfil como lo ven las apps (y el chat): sin claves, de cada proveedor
 * solo sus últimos 4 caracteres. `null` sin perfil.
 */
export async function getProfile(auth: RequestAuth): Promise<Profile | null> {
  const [profile, keys] = await Promise.all([
    ProfileModel.find(auth),
    ProviderKeyModel.list(auth)
  ])
  if (!profile) return null

  return {
    id: auth.user.id,
    email: auth.user.email ?? "",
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
    providers: keys.map((key) => ({
      id: key.provider,
      keyHint: key.apiKey.slice(-4),
      baseUrl: key.baseUrl
    }))
  }
}
