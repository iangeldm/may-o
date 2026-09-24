import "server-only"
import type { ProviderCredential, ProviderId } from "@/libs/ai/providers"
import { getSession } from "@/libs/supabase/session"

/**
 * Las claves completas del usuario, solo para el servidor.
 * No es una action a propósito: las actions se pueden llamar desde el navegador.
 */
export async function getProviderCredentials(): Promise<ProviderCredential[]> {
  const { supabase, user } = await getSession()
  if (!user) return []

  const { data } = await supabase
    .from("provider_keys")
    .select("provider, api_key, base_url")
    .eq("user_id", user.id)

  return (data ?? []).map((row) => ({
    provider: row.provider as ProviderId,
    apiKey: row.api_key,
    baseUrl: row.base_url
  }))
}
