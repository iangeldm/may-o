import { type Href, Redirect, Slot } from "expo-router"
import { SITE } from "@/config/site"
import { useSession } from "@/libs/supabase/session-provider"

/** Como el `proxy.ts` de la web: con sesión, el acceso lleva al chat. */
export default function AuthLayout() {
  const { session, loading } = useSession()
  if (loading) return null
  if (session) return <Redirect href={SITE.routes.chat as Href} />
  return <Slot />
}
