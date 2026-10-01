"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { LOCAL_MODELS_ENABLED } from "@/libs/ai/providers"
import { plural } from "@/libs/format"
import { checkConnection } from "@/libs/mcp/check-connection"
import { startOAuth } from "@/libs/mcp/oauth"
import { HEADER_NAME, usesKey } from "@/libs/mcp/types"
import { checkUrl } from "@/libs/mcp/url-guard"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { ConnectionAuth } from "../types"

const { perUser, nameLength } = SITE.limits.connections
const AUTH_TYPES: ConnectionAuth[] = ["none", "bearer", "header", "oauth"]
// Un nombre de header HTTP válido.

type ConnectionForm = ReturnType<typeof readForm>

/**
 * Crea (`null`) o edita una conexión y la prueba. Al editar, una clave vacía
 * conserva la guardada.
 */
export async function saveConnection(
  connectionId: string | null,
  _previous: ActionResult,
  formData: FormData
): Promise<ActionResult> {
  const form = readForm(formData)
  const { secret, ...fields } = form

  const problem = validate(form, connectionId !== null)
  if (problem) return { error: problem, fields }

  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION, fields }

  const row = {
    name: form.name,
    url: form.url,
    auth_type: form.authType,
    header_name: form.authType === "header" ? form.headerName : null,
    // Sin clave nueva se conserva la guardada (salvo si ya no usa clave).
    ...(secret || !usesKey(form.authType) ? { secret } : {}),
    updated_at: new Date().toISOString()
  }

  let id = connectionId
  if (id) {
    const { error } = await supabase
      .from("mcp_connections")
      .update(row)
      .eq("id", id)
      .eq("user_id", user.id)
    if (error) return { error: SAVE_ERROR, fields }
  } else {
    const { count } = await supabase
      .from("mcp_connections")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
    if ((count ?? 0) >= perUser) {
      return { error: `Puedes tener hasta ${perUser} conexiones.`, fields }
    }

    const { data, error } = await supabase
      .from("mcp_connections")
      .insert(row)
      .select("id")
      .single()
    if (error) return { error: SAVE_ERROR, fields }
    id = data.id
  }

  // Con OAuth, falta iniciar sesión en el servicio.
  if (form.authType === "oauth") {
    revalidatePath(SITE.routes.extensions, "layout")
    try {
      const url = await startOAuth({ id, url: form.url, catalogId: null })
      if (url) return { redirect: url.toString() }
    } catch {
      return {
        warning:
          "Guardada, pero el servidor no dejó iniciar sesión. Revisa la dirección o usa una clave."
      }
    }
  }

  const check = await checkConnection(id)
  revalidatePath(SITE.routes.extensions, "layout")

  if ("error" in check) {
    return { warning: `Guardada, pero no respondió: ${check.error}` }
  }
  return {
    message: `Conectada: ${plural(check.count, "herramienta", "herramientas")}.`
  }
}

function readForm(formData: FormData) {
  const read = (key: string) => String(formData.get(key) ?? "").trim()
  return {
    name: read("name"),
    url: read("url"),
    authType: (read("authType") || "none") as ConnectionAuth,
    headerName: read("headerName"),
    secret: read("secret")
  }
}

function validate(form: ConnectionForm, editing: boolean): string | null {
  if (!form.name || form.name.length > nameLength) {
    return `Ponle un nombre de hasta ${nameLength} caracteres.`
  }

  const urlProblem = checkUrl(form.url, LOCAL_MODELS_ENABLED)
  if (urlProblem) return urlProblem

  if (!AUTH_TYPES.includes(form.authType)) return "Elige cómo se autentica."

  if (form.authType === "header" && !HEADER_NAME.test(form.headerName)) {
    return "Escribe el nombre del header (p. ej. X-Api-Key)."
  }

  const needsSecret = usesKey(form.authType) && !editing
  if (needsSecret && !form.secret) return "Pega la clave del servidor."

  return null
}
