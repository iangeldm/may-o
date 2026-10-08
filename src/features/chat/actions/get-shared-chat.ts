"use server"

import { api } from "@/libs/api/server"
import type { SharedChat } from "../types"

/**
 * Una conversación compartida, o `null` si el enlace no existe o se cortó.
 * Sin sesión a propósito: la lee cualquiera con el enlace.
 */
export async function getSharedChat(
  shareId: string
): Promise<SharedChat | null> {
  return api
    .get<SharedChat | null>(`/shared/${encodeURIComponent(shareId)}`)
    .catch(() => null)
}
