"use server"

import { api } from "@/libs/api/server"
import type { VoiceOption } from "../types"

/** Las voces de OpenAI y ElevenLabs que permiten las claves del usuario. */
export async function getCloudVoices(): Promise<VoiceOption[]> {
  return api.get<VoiceOption[]>("/voices").catch(() => [])
}
