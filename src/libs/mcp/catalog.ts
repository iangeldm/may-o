// Copiado de may-o/src/libs/mcp/catalog.ts (scripts/sync-shared.mjs). No editar aquí.
/*
 * Los tipos del catálogo de conectores: servidores MCP oficiales de cada
 * servicio, listos para conectar con un botón. La lista la da May-O Server
 * (`GET /api/connectors`); casi todos usan OAuth, algunos solo una clave.
 */

type CatalogAuth = "oauth" | "bearer" | "none"

/**
 * Servicios sin registro automático: usan el cliente OAuth que May-O Server
 * tiene en sus variables de entorno. Sin ellas no se ofrecen.
 */
type RegisteredClient = "google" | "slack"

export interface CatalogConnector {
  id: string
  name: string
  description: string
  group: ConnectorGroup
  url: string
  auth: CatalogAuth
  /** Solo OAuth: cliente registrado por la app (si no, se registra solo). */
  client?: RegisteredClient
  /** Solo OAuth: los permisos que se piden. */
  scopes?: string[]
  /** Solo con clave: dónde se consigue y cómo se llama. */
  keyUrl?: string
  keyLabel?: string
}

export const CONNECTOR_GROUPS = [
  "Google",
  "Trabajo en equipo",
  "Diseño",
  "Desarrollo",
  "Negocio",
  "Conocimiento",
  "Todo en uno"
] as const

export type ConnectorGroup = (typeof CONNECTOR_GROUPS)[number]
