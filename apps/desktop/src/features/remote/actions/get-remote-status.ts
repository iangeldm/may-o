"use server"

import { remoteFetch, remoteJson } from "../libs/remote-client"
import { remoteFailure } from "../libs/remote-result"
import type { RemoteMe, RemoteStatus } from "../types"

/** Probar la conexión: la salud del servidor (versión) y quién eres en él. */
export async function getRemoteStatus(): Promise<RemoteStatus> {
  try {
    const health = await remoteFetch("/v1/health")
    const { version } = (await health.json()) as { version?: string }
    const me = await remoteJson<RemoteMe>("/v1/me")
    return { ok: true, version: version ?? "?", me }
  } catch (error) {
    return { ok: false, ...remoteFailure(error) }
  }
}
