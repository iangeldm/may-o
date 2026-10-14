import { api } from "@/libs/api"
import type { VoiceOption } from "../types"

/*
 * Las voces: la misma ruta de May-O Server que usan la web y el escritorio
 * (/api/voices).
 */

/** Las voces de la nube que permiten las claves del usuario (vacío si ninguna). */
export async function getCloudVoices(): Promise<VoiceOption[]> {
  return api.get<VoiceOption[]>("/voices").catch(() => [])
}
