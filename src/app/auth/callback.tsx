import { type Href, Redirect } from "expo-router"
import { SITE } from "@/config/site"

/**
 * Adonde vuelve Google (mayo://auth/callback). El código lo cambia por la
 * sesión `signInWithGoogle`; si la app se abrió por este enlace, sigue al chat.
 */
export default function AuthCallback() {
  return <Redirect href={SITE.routes.chat as Href} />
}
