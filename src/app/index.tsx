import { type Href, Redirect } from "expo-router"
import { SITE } from "@/config/site"
import { useSession } from "@/libs/supabase/session-provider"

/** La app no tiene landing: con sesión, al chat; sin ella, a iniciar sesión. */
export default function Index() {
  const { session, loading } = useSession()
  if (loading) return null
  return (
    <Redirect
      href={(session ? SITE.routes.chat : SITE.routes.signIn) as Href}
    />
  )
}
