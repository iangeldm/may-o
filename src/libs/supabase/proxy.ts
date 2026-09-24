import { type NextRequest, NextResponse } from "next/server"
import { createServerClient } from "@supabase/ssr"
import { SITE } from "@/config/site"
import type { Database } from "./database.types"

// Rutas que exigen sesión y rutas solo para quien no la tiene.
const PRIVATE_ROUTES = [
  SITE.routes.chat,
  SITE.routes.battle,
  SITE.routes.projects,
  SITE.routes.extensions
]
const AUTH_ROUTES = [SITE.routes.signIn, SITE.routes.signUp]

/**
 * Corre antes de cada página (ver `proxy.ts`): refresca la sesión con
 * `getUser()` (la valida con Supabase, no solo la cookie) y redirige:
 * sin sesión en /chat → /signin; con sesión en /signin o /signup → /chat.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value)
          }
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options)
          }
        }
      }
    }
  )

  const {
    data: { user }
  } = await supabase.auth.getUser()

  const path = request.nextUrl.pathname
  const isPrivate = PRIVATE_ROUTES.some((route) => path.startsWith(route))
  const isAuthPage = AUTH_ROUTES.some((route) => path.startsWith(route))

  if (!user && isPrivate) {
    return NextResponse.redirect(new URL(SITE.routes.signIn, request.url))
  }
  if (user && isAuthPage) {
    return NextResponse.redirect(new URL(SITE.routes.chat, request.url))
  }

  return response
}
