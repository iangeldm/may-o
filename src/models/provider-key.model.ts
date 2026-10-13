import type { ProviderCredential, ProviderId } from "@/libs/ai/providers"
import type { RequestAuth } from "@/types/auth"

/** Lo que se muestra de una clave: el proveedor y sus últimos 4 caracteres. */
export interface ProviderKeyHint {
  provider: ProviderId
  keyHint: string
  baseUrl: string | null
}

/*
 * Las claves de IA de la persona (`provider_keys`). Viven cifradas en
 * Supabase Vault: la tabla solo tiene el id del secreto y los últimos 4
 * caracteres. La clave completa solo existe aquí, en memoria, mientras se
 * usa: ningún controller la devuelve.
 */
export class ProviderKeyModel {
  /** Las claves descifradas (para llamar a los proveedores). */
  static async list(auth: RequestAuth): Promise<ProviderCredential[]> {
    const { data } = await auth.supabase.rpc("provider_key_secrets")

    return (data ?? []).map((row) => ({
      provider: row.provider as ProviderId,
      apiKey: row.api_key,
      baseUrl: row.base_url
    }))
  }

  /** Solo los últimos 4 caracteres (el perfil): no descifra nada. */
  static async hints(auth: RequestAuth): Promise<ProviderKeyHint[]> {
    const { data } = await auth.supabase
      .from("provider_keys")
      .select("provider, key_hint, base_url")
      .eq("user_id", auth.user.id)

    return (data ?? []).map((row) => ({
      provider: row.provider as ProviderId,
      keyHint: row.key_hint,
      baseUrl: row.base_url
    }))
  }

  /** Crea o reemplaza la clave de un proveedor (en el Vault); `false` si falló. */
  static async save(
    auth: RequestAuth,
    provider: string,
    apiKey: string,
    baseUrl: string | null
  ): Promise<boolean> {
    const { error } = await auth.supabase.rpc("save_provider_key", {
      p_provider: provider,
      p_api_key: apiKey,
      p_base_url: baseUrl
    })
    return !error
  }

  /** Borra la clave; un trigger borra también su secreto del Vault. */
  static async delete(auth: RequestAuth, provider: string): Promise<boolean> {
    const { error } = await auth.supabase
      .from("provider_keys")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("provider", provider)
    return !error
  }
}
