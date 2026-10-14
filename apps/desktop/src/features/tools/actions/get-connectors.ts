"use server"

import { api } from "@/libs/api/server"
import type { CatalogConnector } from "@/libs/mcp/catalog"

/** El catálogo de conectores que ofrece el servidor (depende de sus variables). */
export async function getConnectors(): Promise<CatalogConnector[]> {
  return api.get<CatalogConnector[]>("/connectors").catch(() => [])
}
