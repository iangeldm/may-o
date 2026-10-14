"use server"

import { remoteJson } from "../libs/remote-client"
import { remoteFailure } from "../libs/remote-result"

/** El modelo que usa tu agente en el servidor ("proveedor:modelo"); el servidor lo revisa. */
export async function setRemoteModel(
  model: string
): Promise<{ error?: string }> {
  const id = model.trim()
  if (id.length < 3 || id.length > 200 || !id.includes(":")) {
    return {
      error:
        "Escribe el modelo como proveedor:modelo, p. ej. openrouter:openrouter/free"
    }
  }
  return remoteJson("/v1/settings", {
    method: "PUT",
    body: JSON.stringify({ model: id })
  })
    .then(() => ({}))
    .catch(remoteFailure)
}
