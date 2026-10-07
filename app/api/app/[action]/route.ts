import { deletePlugin } from "@/features/plugins/actions/delete-plugin"
import { getPlugin } from "@/features/plugins/actions/get-plugin"
import { getPlugins } from "@/features/plugins/actions/get-plugins"
import { getReviewQueue } from "@/features/plugins/actions/get-review-queue"
import { installPlugin } from "@/features/plugins/actions/install-plugin"
import { reviewPlugin } from "@/features/plugins/actions/review-plugin"
import { savePlugin } from "@/features/plugins/actions/save-plugin"
import { submitPlugin } from "@/features/plugins/actions/submit-plugin"
import { uninstallPlugin } from "@/features/plugins/actions/uninstall-plugin"
import { connectCatalog } from "@/features/tools/actions/connect-catalog"
import { deleteConnection } from "@/features/tools/actions/delete-connection"
import { getConnections } from "@/features/tools/actions/get-connections"
import { getConnectors } from "@/features/tools/actions/get-connectors"
import { getToolPermissions } from "@/features/tools/actions/get-tool-permissions"
import { reconnectConnection } from "@/features/tools/actions/reconnect-connection"
import { revokeToolPermission } from "@/features/tools/actions/revoke-tool-permission"
import { saveConnection } from "@/features/tools/actions/save-connection"
import { setConnectionApproval } from "@/features/tools/actions/set-connection-approval"
import { testConnection } from "@/features/tools/actions/test-connection"
import { getCloudVoices } from "@/features/voice/actions/get-cloud-voices"
import { getProfile } from "@/libs/profile"

// Probar una conexión o instalar una extensión puede tardar.
export const maxDuration = 60

/*
 * Las acciones de Extensiones, Conectores y voces para la app (móvil y escritorio),
 * que no puede llamar server actions. Son las mismas de la web, con sus
 * validaciones: aquí solo se reciben los argumentos en JSON.
 */

type Args = unknown[]

const ACTIONS: Record<string, (args: Args) => Promise<unknown>> = {
  getPlugins: () => getPlugins(),
  getPlugin: ([slug]) => getPlugin(String(slug)),
  getReviewQueue: () => getReviewQueue(),
  installPlugin: ([id, secrets]) =>
    installPlugin(String(id), toSecrets(secrets)),
  uninstallPlugin: ([id]) => uninstallPlugin(String(id)),
  savePlugin: ([id, text, secrets]) =>
    savePlugin(id ? String(id) : null, String(text ?? ""), toSecrets(secrets)),
  submitPlugin: ([id]) => submitPlugin(String(id)),
  deletePlugin: ([id]) => deletePlugin(String(id)),
  reviewPlugin: ([id, reviewedAt, decision, note]) =>
    reviewPlugin(
      String(id),
      String(reviewedAt),
      decision === "published" ? "published" : "rejected",
      String(note ?? "")
    ),
  getConnectors: () => getConnectors(),
  getConnections: () => getConnections(),
  connectCatalog: ([id]) => connectCatalog(String(id)),
  reconnectConnection: ([id]) => reconnectConnection(String(id)),
  testConnection: ([id]) => testConnection(String(id)),
  deleteConnection: ([id]) => deleteConnection(String(id)),
  setConnectionApproval: ([id, approval]) =>
    setConnectionApproval(
      String(id),
      approval as Parameters<typeof setConnectionApproval>[1]
    ),
  // El formulario de la web llega como objeto: se arma su FormData.
  saveConnection: ([id, fields]) =>
    saveConnection(id ? String(id) : null, {}, toFormData(fields)),
  getToolPermissions: () => getToolPermissions(),
  revokeToolPermission: ([tool]) => revokeToolPermission(String(tool)),
  getCloudVoices: () => getCloudVoices()
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> }
) {
  const { action } = await params
  const run = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined
  if (!run) return new Response("Esa acción no existe.", { status: 404 })

  const profile = await getProfile()
  if (!profile) return new Response("Inicia sesión.", { status: 401 })

  const body = (await request.json().catch(() => ({}))) as { args?: unknown }
  const args = Array.isArray(body.args) ? body.args : []
  return Response.json((await run(args)) ?? null)
}

function toSecrets(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {}
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, String(item ?? "")])
  )
}

function toFormData(value: unknown): FormData {
  const formData = new FormData()
  for (const [key, item] of Object.entries(toSecrets(value))) {
    formData.set(key, item)
  }
  return formData
}
