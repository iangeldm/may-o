import type { Effort } from "@/libs/ai/efforts"
import type { ProviderId } from "@/libs/ai/providers"

/** Un proveedor conectado. Nunca trae la clave: solo sus últimos 4 caracteres. */
export interface ConnectedProvider {
  id: ProviderId
  keyHint: string
  baseUrl: string | null
}

/** El perfil que ve la interfaz. Nunca trae claves. */
export interface Profile {
  id: string
  email: string
  fullName: string
  /** Sin "@" y en minúsculas; `null` si aún no eligió. */
  username: string | null
  /** Cómo quiere que la IA le llame. */
  nickname: string
  occupation: string
  about: string
  systemPrompt: string
  /** Lo que la IA recuerda de la persona entre conversaciones. */
  memory: string
  memoryEnabled: boolean
  memoryUpdatedAt: string | null
  defaultModel: string
  defaultEffort: Effort
  showPaidModels: boolean
  /** Revisa las extensiones (el rol solo se cambia por SQL). */
  isAdmin: boolean
  providers: ConnectedProvider[]
}
