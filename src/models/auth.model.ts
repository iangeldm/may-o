import type { Session } from "@supabase/supabase-js"
import { ENV } from "@/config/env"
import { SITE } from "@/config/site"
import { createAnonClient, createUserClient } from "@/libs/supabase/client"

/** Lo que guarda un cliente. `expiresAt` en segundos (Unix). */
export interface AuthSession {
  accessToken: string
  refreshToken: string
  expiresAt: number
  user: { id: string; email: string }
}

// Así se llama la clave del verificador PKCE en el almacenamiento de Supabase.
const STORAGE_KEY = "mayo"
const VERIFIER_KEY = `${STORAGE_KEY}-code-verifier`

/*
 * Supabase Auth: el único lugar que inicia, crea, renueva y cierra sesiones.
 * Cada método devuelve la sesión o `{ error }` de Supabase tal cual; los
 * mensajes para la persona los pone el controller.
 */
export class AuthModel {
  static async signIn(email: string, password: string) {
    const { data, error } = await createAnonClient().auth.signInWithPassword({
      email,
      password
    })
    return { session: toAuthSession(data.session), error }
  }

  /** El trigger copia `full_name` y `terms_version` a `profiles`. */
  static async signUp(email: string, password: string, fullName: string) {
    const { data, error } = await createAnonClient().auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, terms_version: SITE.legal.version }
      }
    })
    return { session: toAuthSession(data.session), error }
  }

  static async refresh(refreshToken: string) {
    const { data } = await createAnonClient().auth.refreshSession({
      refresh_token: refreshToken
    })
    return toAuthSession(data.session)
  }

  static async signOut(accessToken: string) {
    await fetch(`${ENV.SUPABASE_URL}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: {
        apikey: ENV.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`
      }
    }).catch(() => undefined)
  }

  /** La página de Google y el verificador PKCE (se guarda hasta que vuelve). */
  static async startGoogle(redirectTo: string) {
    const values = new Map<string, string>()
    const { data, error } = await pkceClient(values).auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true }
    })
    const verifier = values.get(VERIFIER_KEY)
    if (error || !data.url || !verifier) return null
    return { url: data.url, verifier }
  }

  /** Cambia el código de Google por la sesión. */
  static async finishGoogle(code: string, verifier: string) {
    const values = new Map([[VERIFIER_KEY, verifier]])
    const { data } = await pkceClient(values).auth.exchangeCodeForSession(code)
    return toAuthSession(data.session)
  }

  /** Guarda qué versión de los términos aceptó (cuenta nueva con Google). */
  static async acceptTerms(session: AuthSession, version: string) {
    await createUserClient(session.accessToken)
      .from("profiles")
      .update({
        terms_version: version,
        terms_accepted_at: new Date().toISOString()
      })
      .eq("id", session.user.id)
      .is("terms_version", null)
  }
}

function toAuthSession(session: Session | null): AuthSession | null {
  if (!session) return null
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt:
      session.expires_at ?? Math.floor(Date.now() / 1000) + session.expires_in,
    user: { id: session.user.id, email: session.user.email ?? "" }
  }
}

/** Un cliente con PKCE que guarda el verificador en `values` (solo esta petición). */
function pkceClient(values: Map<string, string>) {
  return createAnonClient({
    flowType: "pkce",
    storageKey: STORAGE_KEY,
    storage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value)
      },
      removeItem: (key) => {
        values.delete(key)
      }
    }
  })
}
