"use server"

import type { CatalogConnector } from "@/libs/mcp/catalog"
import { availableConnectors } from "@/libs/mcp/oauth-clients"
import { getSession } from "@/libs/supabase/session"

/** El catálogo de conectores que ofrece este despliegue (depende de sus variables). */
export async function getConnectors(): Promise<CatalogConnector[]> {
  const { user } = await getSession()
  if (!user) return []

  return availableConnectors()
}
