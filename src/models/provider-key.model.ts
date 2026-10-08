import type { ProviderCredential, ProviderId } from "@/libs/ai/providers"
import { BaseModel } from "./base.model"

/*
 * Las claves de IA de la persona (`provider_keys`). La clave completa solo
 * vive en el servidor: ningún controller la devuelve.
 */
export class ProviderKeyModel extends BaseModel {
  async list(): Promise<ProviderCredential[]> {
    const { data } = await this.db
      .from("provider_keys")
      .select("provider, api_key, base_url")
      .eq("user_id", this.userId)

    return (data ?? []).map((row) => ({
      provider: row.provider as ProviderId,
      apiKey: row.api_key,
      baseUrl: row.base_url
    }))
  }
}
