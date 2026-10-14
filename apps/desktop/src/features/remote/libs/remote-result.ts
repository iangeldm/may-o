import "server-only"
import { RemoteError } from "./remote-client"

/** Un fallo de una acción remota como `{ error }` para mostrarlo. */
export function remoteFailure(error: unknown): { error: string } {
  if (error instanceof RemoteError) return { error: error.message }
  return { error: "Algo falló al hablar con tu servidor." }
}
