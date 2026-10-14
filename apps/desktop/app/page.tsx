import { redirect } from "next/navigation"
import { SITE } from "@/config/site"
import { getSession } from "@/libs/session"

/** El escritorio no tiene landing: con sesión va al chat; sin ella, a entrar. */
export default async function Home() {
  const { user } = await getSession()
  redirect(user ? SITE.routes.chat : SITE.routes.signIn)
}
