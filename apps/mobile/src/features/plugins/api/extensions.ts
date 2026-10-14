import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { getSkills } from "@/features/skills/api/skills"
import type { Skill } from "@/features/skills/types"
import type {
  ApprovalMode,
  Connection,
  ToolPermission
} from "@/features/tools/types"
import { api, apiError } from "@/libs/api"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import type { ActionResult } from "@/types/action-result"
import type { PluginDetail, PluginSummary } from "../types"

/*
 * Extensiones y conectores: las mismas rutas de May-O Server que usan la web
 * y el escritorio. Instalar copia skills y servidores, y los conectores hablan
 * con servidores MCP, todo con claves que solo tiene el servidor.
 */

// Adónde vuelve el inicio de sesión de un conector (el servidor lo reenvía aquí).
const OAUTH_RETURN = Linking.createURL("mcp-oauth")
const RETURN_HEADERS = { headers: { "x-app-return": OAUTH_RETURN } }

const getPlugins = () => api.get<PluginSummary[]>("/plugins").catch(() => [])
export const getPlugin = (slug: string) =>
  api
    .get<PluginDetail | null>(`/plugins/${encodeURIComponent(slug)}`)
    .catch(() => null)
export const getReviewQueue = () =>
  api.get<PluginDetail[]>("/plugins/review").catch(() => [])
const getConnectors = () =>
  api.get<CatalogConnector[]>("/connectors").catch(() => [])
const getConnections = () =>
  api.get<Connection[]>("/connections").catch(() => [])
const getToolPermissions = () =>
  api.get<ToolPermission[]>("/tool-permissions").catch(() => [])

export const installPlugin = (id: string, secrets: Record<string, string>) =>
  api.post<ActionResult>(`/plugins/${id}/install`, { secrets }).catch(apiError)
export const uninstallPlugin = (id: string) =>
  api.delete<ActionResult>(`/plugins/${id}/install`).catch(apiError)
export const submitPlugin = (id: string) =>
  api.post<ActionResult>(`/plugins/${id}/submit`).catch(apiError)
export const deletePlugin = (id: string) =>
  api.delete<ActionResult>(`/plugins/${id}`).catch(apiError)
export const reviewPlugin = (
  id: string,
  reviewedAt: string,
  decision: "published" | "rejected",
  note: string
) =>
  api
    .post<ActionResult>(`/plugins/${id}/review`, { reviewedAt, decision, note })
    .catch(apiError)
export const savePlugin = (
  id: string | null,
  text: string,
  secrets: Record<string, string>
) =>
  api
    .post<ActionResult & { slug?: string }>("/plugins", { id, text, secrets })
    .catch(apiError)

export const connectCatalog = (id: string) =>
  api
    .post<ActionResult>(`/connections/catalog/${id}`, {}, RETURN_HEADERS)
    .catch(apiError)
export const reconnectConnection = (id: string) =>
  api
    .post<ActionResult>(`/connections/${id}/reconnect`, {}, RETURN_HEADERS)
    .catch(apiError)
export const testConnection = (id: string) =>
  api.post<ActionResult>(`/connections/${id}/test`).catch(apiError)
export const deleteConnection = (id: string) =>
  api.delete<ActionResult>(`/connections/${id}`).catch(apiError)
export const setConnectionApproval = (id: string, approval: ApprovalMode) =>
  api
    .patch<ActionResult>(`/connections/${id}/approval`, { approval })
    .catch(apiError)
export const saveConnection = (
  id: string | null,
  fields: {
    name: string
    url: string
    authType: string
    headerName: string
    secret: string
  }
) =>
  api
    .post<ActionResult>("/connections", { id, ...fields }, RETURN_HEADERS)
    .catch(apiError)
export const revokeToolPermission = (tool: string) =>
  api
    .delete<ActionResult>(`/tool-permissions/${encodeURIComponent(tool)}`)
    .catch(apiError)

/** Todo lo que muestra el marketplace, de una vez. */
export async function loadMarketplace(): Promise<{
  plugins: PluginSummary[]
  skills: Skill[]
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
}> {
  const [plugins, skills, connections, permissions, connectors] =
    await Promise.all([
      getPlugins(),
      getSkills(),
      getConnections(),
      getToolPermissions(),
      getConnectors()
    ])
  return { plugins, skills, connections, permissions, connectors }
}

/**
 * Inicia sesión en un servicio (OAuth de un conector): lo abre en el
 * navegador del sistema; el servidor reenvía el código a la app y aquí se
 * termina.
 */
async function finishServiceLogin(
  authorizationUrl: string
): Promise<{ connected?: string; error?: string; cancelled?: boolean }> {
  const result = await WebBrowser.openAuthSessionAsync(
    authorizationUrl,
    OAUTH_RETURN
  )
  if (result.type !== "success") return { cancelled: true }

  const { queryParams } = Linking.parse(result.url)
  const read = (key: string) =>
    typeof queryParams?.[key] === "string" ? (queryParams[key] as string) : ""
  if (read("error") || !read("code")) {
    return { error: read("error") || "No se completó el inicio de sesión." }
  }

  return api
    .post<{ connected?: string; error?: string }>("/mcp/oauth/finish", {
      code: read("code"),
      state: read("state")
    })
    .catch(apiError)
}

/**
 * Lo que devuelve conectar: si trae `redirect`, inicia sesión y termina aquí
 * mismo. Así cada pantalla solo ve el resultado final.
 */
export async function followLogin(result: ActionResult): Promise<ActionResult> {
  if (!result.redirect) return result
  const login = await finishServiceLogin(result.redirect)
  if (login.cancelled) return { info: "No se completó el inicio de sesión." }
  if (login.error) return { error: login.error }
  return {
    message: `${login.connected} quedó conectado. Ya puedes usarlo en el chat.`
  }
}
