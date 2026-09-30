import "server-only"
import {
  type ProviderCredential,
  type ProviderId,
  availableProviders,
  findProvider,
  parseModelId
} from "@/libs/ai/providers"
import { getSession } from "@/libs/supabase/session"

/**
 * No es una action a propósito: las actions se pueden llamar desde el
 * navegador.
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

/**
 * La clave para usar ese modelo ("<proveedor>:<modelo>"), o por qué no se
 * puede. Trae también todas las claves (el chat las usa para los documentos).
 */
export async function getModelCredential(model: string) {
  const { source, modelId } = parseModelId(model)
  const credentials = await getProviderCredentials()
  const credential = credentials.find((item) => item.provider === source)
  const allowed = availableProviders().some((item) => item.id === source)
  if (!credential || !allowed) {
    const name = findProvider(source)?.name ?? "ese proveedor"
    return {
      error: `Conecta tu clave de ${name} en Configuración → Proveedores.`
    } as const
  }

  return { credential, credentials, source, modelId }
}
