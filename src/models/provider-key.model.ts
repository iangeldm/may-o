import type { ProviderCredential, ProviderId } from "@/libs/ai/providers"
import type { RequestAuth } from "@/types/auth"

/*
 * Las claves de IA de la persona (`provider_keys`). La clave completa solo
 * vive en el servidor: ningún controller la devuelve.
 */
export class ProviderKeyModel {
  static async list(auth: RequestAuth): Promise<ProviderCredential[]> {
    const { data } = await auth.supabase
      .from("provider_keys")
      .select("provider, api_key, base_url")
      .eq("user_id", auth.user.id)

    return (data ?? []).map((row) => ({
      provider: row.provider as ProviderId,
      apiKey: row.api_key,
      baseUrl: row.base_url
    }))
  }

  /** Crea o reemplaza la clave de un proveedor; `false` si falló. */
  static async save(
    auth: RequestAuth,
    provider: string,
    apiKey: string,
    baseUrl: string | null
  ): Promise<boolean> {
    const { error } = await auth.supabase.from("provider_keys").upsert(
      {
        user_id: auth.user.id,
        provider,
        api_key: apiKey,
        base_url: baseUrl,
        updated_at: new Date().toISOString()
      },
      { onConflict: "user_id,provider" }
    )
    return !error
  }

  static async delete(auth: RequestAuth, provider: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("provider_keys")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("provider", provider)
    return !error
  }
}
