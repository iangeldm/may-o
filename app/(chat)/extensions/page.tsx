import { redirect } from "next/navigation"
import { isSettingsTab, settingsUrl } from "@/features/user"

/*
 * Las extensiones viven en Configuración. Esta dirección queda para los
 * enlaces de siempre y para volver de iniciar sesión en un servicio:
 * ?kind=skills|connectors|extensions, ?scope=mine|discover y ?connected= u
 * ?oauth_error= abren esa sección con su aviso.
 */
export default async function ExtensionsPage({
  searchParams
}: {
  searchParams: Promise<{
    kind?: string
    scope?: string
    connected?: string
    oauth_error?: string
  }>
}) {
  const { kind, scope, connected, oauth_error } = await searchParams

  redirect(
    settingsUrl({
      tab: isSettingsTab(kind) ? kind : "extensions",
      scope: scope === "mine" ? "mine" : "discover",
      notice: { connected, error: oauth_error }
    })
  )
}
