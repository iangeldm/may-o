"use server"

import { remoteJson } from "../libs/remote-client"
import { isRemoteId } from "../libs/remote-ids"
import { remoteFailure } from "../libs/remote-result"

/** Borra una conversación de tu servidor. */
export async function deleteRemoteThread(
  id: string
): Promise<{ error?: string }> {
  if (!isRemoteId(id)) return { error: "Conversación no válida." }
  return remoteJson(`/v1/threads/${id}`, { method: "DELETE" })
    .then(() => ({}))
    .catch(remoteFailure)
}
