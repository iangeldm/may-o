import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { getSkills } from "@/features/skills/api/skills"
import type { Skill } from "@/features/skills/types"
import type {
  ApprovalMode,
  Connection,
  ToolPermission
} from "@/features/tools/types"
import { apiPost } from "@/libs/api"
import type { CatalogConnector } from "@/libs/mcp/catalog"
import type { ActionResult } from "@/types/action-result"
import type { PluginDetail, PluginSummary } from "../types"

/*
 * Extensiones y conectores van a la web (/api/app/<acción>): instalar copia
 * skills y servidores, y los conectores hablan con servidores MCP, todo con
 * claves que solo tiene el servidor. Son las mismas acciones de la web.
 */

// Adónde vuelve el inicio de sesión de un conector (la web lo reenvía aquí).
const OAUTH_RETURN = Linking.createURL("mcp-oauth")

const FAILED: ActionResult = {
  error: "No pudimos hablar con el servidor. Revisa tu conexión."
}

async function call<T>(action: string, ...args: unknown[]): Promise<T> {
  return apiPost<T>(
    `/api/app/${action}`,
    { args },
    { "x-app-return": OAUTH_RETURN }
  )
}

// Las que devuelven `ActionResult`: un fallo de red también es un resultado.
async function act(action: string, ...args: unknown[]): Promise<ActionResult> {
  try {
    return (await call<ActionResult | null>(action, ...args)) ?? {}
  } catch {
    return FAILED
  }
}

export const getPlugins = () => call<PluginSummary[]>("getPlugins")
export const getPlugin = (slug: string) =>
  call<PluginDetail | null>("getPlugin", slug)
export const getReviewQueue = () => call<PluginDetail[]>("getReviewQueue")
export const getConnectors = () => call<CatalogConnector[]>("getConnectors")
export const getConnections = () => call<Connection[]>("getConnections")
export const getToolPermissions = () =>
  call<ToolPermission[]>("getToolPermissions")

export const installPlugin = (id: string, secrets: Record<string, string>) =>
  act("installPlugin", id, secrets)
export const uninstallPlugin = (id: string) => act("uninstallPlugin", id)
export const submitPlugin = (id: string) => act("submitPlugin", id)
export const deletePlugin = (id: string) => act("deletePlugin", id)
export const reviewPlugin = (
  id: string,
  reviewedAt: string,
  decision: "published" | "rejected",
  note: string
) => act("reviewPlugin", id, reviewedAt, decision, note)
export async function savePlugin(
  id: string | null,
  text: string,
  secrets: Record<string, string>
): Promise<ActionResult & { slug?: string }> {
  try {
    return await call("savePlugin", id, text, secrets)
  } catch {
    return FAILED
  }
}

export const connectCatalog = (id: string) => act("connectCatalog", id)
export const reconnectConnection = (id: string) =>
  act("reconnectConnection", id)
export const testConnection = (id: string) => act("testConnection", id)
export const deleteConnection = (id: string) => act("deleteConnection", id)
export const setConnectionApproval = (id: string, approval: ApprovalMode) =>
  act("setConnectionApproval", id, approval)
export const saveConnection = (
  id: string | null,
  fields: {
    name: string
    url: string
    authType: string
    headerName: string
    secret: string
  }
) => act("saveConnection", id, fields)
export const revokeToolPermission = (tool: string) =>
  act("revokeToolPermission", tool)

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
 * navegador del sistema; la web reenvía el código a la app y aquí se termina.
 */
export async function finishServiceLogin(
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

  try {
    return await apiPost("/api/mcp/oauth/finish", {
      code: read("code"),
      state: read("state")
    })
  } catch {
    return FAILED
  }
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
