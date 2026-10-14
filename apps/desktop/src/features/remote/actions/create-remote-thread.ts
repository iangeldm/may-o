"use server"

import { remoteJson } from "../libs/remote-client"
import { remoteFailure } from "../libs/remote-result"
import type { RemoteThread } from "../types"

/** Una conversación nueva en tu servidor (en tu carpeta de allá). */
export async function createRemoteThread(): Promise<
  { id: string } | { error: string }
> {
  return remoteJson<RemoteThread>("/v1/threads", {
    method: "POST",
    body: JSON.stringify({})
  })
    .then((thread) => ({ id: thread.id }))
    .catch(remoteFailure)
}
