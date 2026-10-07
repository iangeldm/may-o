import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { SITE } from "@/config/site"
import { supabase } from "@/libs/supabase/client"
import type { ActionResult } from "@/types/action-result"

/*
 * Las acciones de acceso de la web (may-o/src/features/user/actions/sign-*.ts),
 * con los mismos mensajes y validaciones. Al entrar no se redirige aquí: el
 * marco escucha la sesión y lleva al chat.
 */

WebBrowser.maybeCompleteAuthSession()

/** Inicia sesión con correo y contraseña. */
export async function signIn(input: {
  email: string
  password: string
}): Promise<ActionResult> {
  const email = input.email.trim()
  const { password } = input
  const fields = { email }

  if (!email || !password) {
    return { error: "Escribe tu correo y tu contraseña.", fields }
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { error: "El correo o la contraseña no son correctos.", fields }
  }
  return {}
}

/**
 * El trigger copia el nombre y la versión de los términos aceptados a
 * `profiles`. Si Supabase pide confirmar el correo, aún no hay sesión.
 */
export async function signUp(input: {
  fullName: string
  email: string
  password: string
  acceptTerms: boolean
}): Promise<ActionResult> {
  const fullName = input.fullName.trim()
  const email = input.email.trim()
  const { password } = input
  const fields = { fullName, email }

  if (!fullName || !email || !password) {
    return { error: "Completa tu nombre, tu correo y una contraseña.", fields }
  }
  // La Ley 1581 pide una autorización previa y expresa: sin ella no hay cuenta.
  if (!input.acceptTerms) {
    return {
      error:
        "Para crear la cuenta acepta los términos y la política de tratamiento de datos.",
      fields
    }
  }
  const { passwordMinLength } = SITE.limits.account
  if (password.length < passwordMinLength) {
    return {
      error: `La contraseña debe tener al menos ${passwordMinLength} caracteres.`,
      fields
    }
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, terms_version: SITE.legal.version }
    }
  })

  if (error) {
    if (error.message.includes("already registered")) {
      return { error: "Ya existe una cuenta con ese correo.", fields }
    }
    if (error.status === 429) {
      return {
        error: "Hay muchos registros seguidos. Espera unos minutos.",
        fields
      }
    }
    return { error: "No pudimos crear la cuenta. Intenta de nuevo.", fields }
  }

  if (!data.session) {
    return { info: "Revisa tu correo para confirmar la cuenta." }
  }
  return {}
}

const GOOGLE_ERROR = "No pudimos entrar con Google. Intenta de nuevo."

/**
 * Google en el navegador del sistema; vuelve a la app por `mayo://auth/callback`
 * con un código (PKCE) que se cambia por la sesión. Como en la web, una cuenta
 * nueva guarda aquí la versión de los términos que aceptó.
 */
export async function signInWithGoogle(): Promise<ActionResult> {
  const redirectTo = Linking.createURL(SITE.routes.authCallback)

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true }
  })
  if (error || !data.url) return { error: GOOGLE_ERROR }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo)
  if (result.type !== "success") return {}

  const { queryParams } = Linking.parse(result.url)
  const code = typeof queryParams?.code === "string" ? queryParams.code : null
  if (!code) return { error: GOOGLE_ERROR }

  const exchange = await supabase.auth.exchangeCodeForSession(code)
  if (exchange.error) return { error: GOOGLE_ERROR }

  await supabase
    .from("profiles")
    .update({
      terms_version: SITE.legal.version,
      terms_accepted_at: new Date().toISOString()
    })
    .eq("id", exchange.data.user.id)
    .is("terms_version", null)
  return {}
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}
