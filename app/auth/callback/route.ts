import { NextResponse } from "next/server"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"

/**
 * Google vuelve aquí con un código: se cambia por la sesión y entra al chat.
 * Una cuenta nueva aceptó los términos con el aviso junto al botón: aquí se
 * guarda esa prueba (versión y fecha), como pide la Ley 1581.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      await supabase
        .from("profiles")
        .update({
          terms_version: SITE.legal.version,
          terms_accepted_at: new Date().toISOString()
        })
        .eq("id", data.user.id)
        .is("terms_version", null)
      return NextResponse.redirect(`${origin}${SITE.routes.chat}`)
    }
  }

  return NextResponse.redirect(`${origin}${SITE.routes.signIn}?error=google`)
}
