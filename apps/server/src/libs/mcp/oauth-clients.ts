import { ENV } from "@/config/env"
import { CONNECTORS, type RegisteredClient } from "./catalog"

/* Copia de may-o-desktop/src/libs/mcp/oauth-clients.ts. */

const CLIENTS: Record<
  RegisteredClient,
  { id: string | undefined; secret: string | undefined }
> = {
  google: {
    id: ENV.GOOGLE_MCP_CLIENT_ID,
    secret: ENV.GOOGLE_MCP_CLIENT_SECRET
  },
  slack: {
    id: ENV.SLACK_MCP_CLIENT_ID,
    secret: ENV.SLACK_MCP_CLIENT_SECRET
  }
}

/** El cliente registrado de un servicio, o `null` si faltan sus variables. */
export function registeredClient(kind: RegisteredClient) {
  const { id, secret } = CLIENTS[kind]
  if (!id || !secret) return null
  return { client_id: id, client_secret: secret }
}

/** Los conectores que se pueden usar en este despliegue. */
export function availableConnectors() {
  return CONNECTORS.filter(
    (connector) => !connector.client || registeredClient(connector.client)
  )
}
