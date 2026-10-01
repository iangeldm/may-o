import { NextResponse } from "next/server"
import { SITE } from "@/config/site"
import { createClient } from "@/libs/supabase/server"

// Google vuelve aquí con un código: se cambia por la sesión y entra al chat.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${SITE.routes.chat}`)
  }

  return NextResponse.redirect(`${origin}${SITE.routes.signIn}?error=google`)
}
