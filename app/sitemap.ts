import type { MetadataRoute } from "next"
import { SITE } from "@/config/site"

// Las páginas públicas; las del chat piden sesión y no se indexan.
const STATIC_ROUTES: Array<{
  path: string
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]
  priority: number
}> = [
  { path: SITE.routes.home, changeFrequency: "weekly", priority: 1 },
  { path: SITE.routes.legal.privacy, changeFrequency: "yearly", priority: 0.3 },
  { path: SITE.routes.legal.terms, changeFrequency: "yearly", priority: 0.3 },
  { path: SITE.routes.legal.cookies, changeFrequency: "yearly", priority: 0.3 }
]

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date()

  return STATIC_ROUTES.map((route) => ({
    url: `${SITE.site.url}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority
  }))
}
