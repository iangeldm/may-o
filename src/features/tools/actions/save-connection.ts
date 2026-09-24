"use server"

import { revalidatePath } from "next/cache"
import { SITE } from "@/config/site"
import { LOCAL_MODELS_ENABLED } from "@/libs/ai/providers"
import { checkConnection } from "@/libs/mcp/check-connection"
import { checkUrl } from "@/libs/mcp/url-guard"
import { NO_SESSION, SAVE_ERROR, getSession } from "@/libs/supabase/session"
import type { ActionResult } from "@/types/action-result"
import type { ConnectionAuth } from "../types"

const { perUser, nameLength } = SITE.limits.connections
const AUTH_TYPES: ConnectionAuth[] = ["none", "bearer", "header"]
// Un nombre de header HTTP válido.
const HEADER_NAME = /^[A-Za-z0-9-]{1,64}$/

type ConnectionForm = ReturnType<typeof readForm>

/**
 * Crea (`connectionId` = `null`) o edita una conexión MCP
 * (`.bind(null, connectionId)`) y la prueba en el acto. Al editar, una clave
 * vacía conserva la guardada.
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
    ...(secret || form.authType === "none" ? { secret } : {}),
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

  const check = await checkConnection(id)
  revalidatePath(SITE.routes.extensions, "layout")

  if ("error" in check) {
    return { warning: `Guardada, pero no respondió: ${check.error}` }
  }
  const tools =
    check.count === 1 ? "1 herramienta" : `${check.count} herramientas`
  return { message: `Conectada: ${tools}.` }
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

/** El primer problema del formulario, o `null` si está bien. */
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

  const needsSecret = form.authType !== "none" && !editing
  if (needsSecret && !form.secret) return "Pega la clave del servidor."

  return null
}
