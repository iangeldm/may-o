import type { ReactNode } from "react"
import type { Metadata, Viewport } from "next"
import { Funnel_Display, Funnel_Sans } from "next/font/google"
import { ThemeProvider } from "next-themes"
import { JsonLd } from "@/components/seo/json-ld"
import { SITE } from "@/config/site"
import { DESKTOP_SCRIPT, DesktopBridge } from "@/features/desktop"
import {
  buildBusinessSchema,
  buildMetadata,
  buildWebsiteSchema
} from "@/libs/seo"
import "@/styles/globals.css"

// Funnel Display: marca y títulos. Funnel Sans: todo lo demás.
const displayFont = Funnel_Display({
  subsets: ["latin"],
  variable: "--font-display"
})

const bodyFont = Funnel_Sans({
  subsets: ["latin"],
  variable: "--font-body"
})

const baseMetadata = buildMetadata({ path: "/" })

export const metadata: Metadata = {
  metadataBase: new URL(SITE.site.url),
  ...baseMetadata,
  title: {
    default: SITE.seo.title,
    template: SITE.seo.titleTemplate
  },
  applicationName: SITE.brand.name,
  // Los íconos salen de app/icon.tsx y app/apple-icon.tsx.
  manifest: "/manifest.webmanifest"
}

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    {
      media: "(prefers-color-scheme: light)",
      color: SITE.seo.themeColor.light
    },
    { media: "(prefers-color-scheme: dark)", color: SITE.seo.themeColor.dark }
  ]
}

export default function RootLayout({
  children
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang={SITE.site.lang}
      className={`${displayFont.variable} ${bodyFont.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Marca el escritorio antes de pintar (barra de título y Mica). */}
        <script dangerouslySetInnerHTML={{ __html: DESKTOP_SCRIPT }} />
      </head>
      <body>
        <JsonLd schema={[buildBusinessSchema(), buildWebsiteSchema()]} />
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <DesktopBridge />
        </ThemeProvider>
      </body>
    </html>
  )
}
