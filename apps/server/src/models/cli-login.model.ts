import { createAnonClient } from "@/libs/supabase/client"
import type { AuthSession } from "@/models/auth.model"
import type { RequestAuth } from "@/types/auth"

/*
 * Los pedidos de "entrar a mayo con el navegador" (`cli_logins`). Todo pasa
 * por funciones de la base de datos: la tabla no se lee directo y la sesión
 * por entregar vive cifrada en el Vault.
 */
export class CliLoginModel {
  static async create(deviceHash: string, userCode: string, label: string) {
    const { error } = await createAnonClient().rpc("create_cli_login", {
      p_device_hash: deviceHash,
      p_user_code: userCode,
      p_label: label
    })
    return !error
  }

  /** Qué equipo lo pidió y cuándo; `null` si no está pendiente. */
  static async peek(userCode: string) {
    const { data } = await createAnonClient().rpc("peek_cli_login", {
      p_user_code: userCode
    })
    const row = data?.[0]
    return row ? { label: row.label, createdAt: row.created_at } : null
  }

  /** Con la sesión nueva (la de `auth`), solo para la terminal. */
  static async approve(
    auth: RequestAuth,
    userCode: string,
    session: AuthSession
  ) {
    const { data } = await auth.supabase.rpc("approve_cli_login", {
      p_user_code: userCode,
      p_session: JSON.stringify(session)
    })
    return data === true
  }

  static async deny(auth: RequestAuth, userCode: string) {
    const { data } = await auth.supabase.rpc("deny_cli_login", {
      p_user_code: userCode
    })
    return data === true
  }

  /** pending | denied | expired | approved (con la sesión, una sola vez). */
  static async take(deviceHash: string): Promise<{
    status: "pending" | "denied" | "expired" | "approved"
    session: AuthSession | null
  }> {
    const { data } = await createAnonClient().rpc("take_cli_login", {
      p_device_hash: deviceHash
    })
    const row = data?.[0]
    if (!row) return { status: "expired", session: null }
    const status = row.status as "pending" | "denied" | "expired" | "approved"
    if (status !== "approved" || !row.session) return { status, session: null }
    try {
      return { status, session: JSON.parse(row.session) as AuthSession }
    } catch {
      return { status: "expired", session: null }
    }
  }
}
