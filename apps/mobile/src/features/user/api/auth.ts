import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { SITE } from "@/config/site"
import { api, apiError, apiUrl } from "@/libs/api"
import { type AuthSession, setSession } from "@/libs/session"
import type { ActionResult } from "@/types/action-result"

/*
 * Entrar, crear la cuenta y salir: las mismas rutas de May-O Server que usan
 * la web y el escritorio (/api/auth), con los mismos mensajes. Al entrar no se
 * redirige aquí: el marco escucha la sesión y lleva al chat.
 */

WebBrowser.maybeCompleteAuthSession()

type AuthResult = ActionResult & { session?: AuthSession }

/** Guarda la sesión si llegó y devuelve el resto para el formulario. */
async function keep(result: AuthResult): Promise<ActionResult> {
  const { session, ...rest } = result
  if (session) await setSession(session)
  return rest
}

/** Inicia sesión con correo y contraseña. */
export async function signIn(input: {
  email: string
  password: string
}): Promise<ActionResult> {
  return keep(
    await api.post<AuthResult>("/auth/sign-in", input).catch(apiError)
  )
}

/** Si Supabase pide confirmar el correo, aún no hay sesión (llega `info`). */
export async function signUp(input: {
  fullName: string
  email: string
  password: string
  acceptTerms: boolean
}): Promise<ActionResult> {
  return keep(
    await api.post<AuthResult>("/auth/sign-up", input).catch(apiError)
  )
}

const GOOGLE_ERROR = "No pudimos entrar con Google. Intenta de nuevo."

/**
 * Google en el navegador del sistema: va y vuelve por May-O Server, que
 * regresa a la app (`mayo://auth/callback`) con la sesión en el fragmento.
 */
export async function signInWithGoogle(): Promise<ActionResult> {
  const returnTo = Linking.createURL(SITE.routes.authCallback)
  const start = `${apiUrl("/api/auth/google")}?returnTo=${encodeURIComponent(returnTo)}`

  const result = await WebBrowser.openAuthSessionAsync(start, returnTo)
  if (result.type !== "success") return {}

  // El fragmento a mano: el URLSearchParams de React Native no está completo.
  const values = Object.fromEntries(
    (result.url.split("#")[1] ?? "")
      .split("&")
      .map((pair) => pair.split("=").map(decodeURIComponent))
  ) as Record<string, string | undefined>
  const accessToken = values.access_token
  const refreshToken = values.refresh_token
  const expiresAt = Number(values.expires_at)
  if (!accessToken || !refreshToken || !expiresAt) {
    return { error: GOOGLE_ERROR }
  }

  // Se prueba con el servidor antes de guardarla.
  const profile = await api
    .get<{ id: string; email: string }>("/profile", {
      headers: { Authorization: `Bearer ${accessToken}` }
    })
    .catch(() => null)
  if (!profile) return { error: GOOGLE_ERROR }

  await setSession({
    accessToken,
    refreshToken,
    expiresAt,
    user: { id: profile.id, email: profile.email }
  })
  return {}
}

export async function signOut(): Promise<void> {
  await api.post("/auth/sign-out").catch(() => undefined)
  await setSession(null)
}
