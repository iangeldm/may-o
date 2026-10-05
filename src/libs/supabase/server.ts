import { cookies, headers } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import { createClient as createTokenClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"

/**
 * El token de la app móvil y de escritorio: llega en
 * `Authorization: Bearer <jwt>` en vez de en cookies. `null` en la web.
 */
export async function getBearerToken(): Promise<string | null> {
  const header = (await headers()).get("authorization") ?? ""
  const match = /^Bearer\s+(.+)$/i.exec(header)
  return match ? match[1].trim() : null
}

/**
 * En un Server Component no se escriben cookies: se ignora y el proxy las
 * renueva. Con token (la app) se usa ese token y no se toca ninguna cookie;
 * las políticas RLS valen igual.
 */
export async function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!

  const token = await getBearerToken()
  if (token) {
    return createTokenClient<Database>(url, key, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false
      }
    })
  }

  const cookieStore = await cookies()

  return createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options)
          }
        } catch {}
      }
    }
  })
}

/** El cliente de Supabase, para las funciones que lo reciben de una action. */
export type Supabase = Awaited<ReturnType<typeof createClient>>
