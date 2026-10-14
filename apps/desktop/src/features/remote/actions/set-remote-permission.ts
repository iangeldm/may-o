"use server"

import type { PermissionMode } from "@/features/chat"
import { remoteJson } from "../libs/remote-client"
import { isRemoteId } from "../libs/remote-ids"
import { remoteFailure } from "../libs/remote-result"

/** Manual, Auto o Plan de una conversación de tu servidor. */
export async function setRemotePermission(
  id: string,
  mode: PermissionMode
): Promise<{ error?: string }> {
  if (!isRemoteId(id)) return { error: "Conversación no válida." }
  return remoteJson(`/v1/threads/${id}`, {
    method: "PATCH",
    body: JSON.stringify({
      mode: mode === "auto" || mode === "plan" ? mode : "manual"
    })
  })
    .then(() => ({}))
    .catch(remoteFailure)
}
