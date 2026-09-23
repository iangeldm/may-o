import type { NextRequest } from "next/server"
import { updateSession } from "@/libs/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|icon|apple-icon|opengraph-image|manifest.webmanifest|robots.txt|sitemap.xml|.*\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)"
  ]
}
