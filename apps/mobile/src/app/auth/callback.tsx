import { type Href, Redirect } from "expo-router"
import { SITE } from "@/config/site"

/**
 * Adonde vuelve Google (mayo://auth/callback, por May-O Server). La sesión la
 * guarda `signInWithGoogle`; si la app se abrió por este enlace, sigue al chat.
 */
export default function AuthCallback() {
  return <Redirect href={SITE.routes.chat as Href} />
}
