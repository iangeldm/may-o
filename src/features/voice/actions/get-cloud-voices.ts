"use server"

import { getProviderCredentials } from "@/features/user/libs/provider-credentials"
import { listCloudVoices } from "../libs/cloud-voices"
import type { VoiceOption } from "../types"

/** Las voces de OpenAI y ElevenLabs que permiten las claves del usuario. */
export async function getCloudVoices(): Promise<VoiceOption[]> {
  return listCloudVoices(await getProviderCredentials())
}
