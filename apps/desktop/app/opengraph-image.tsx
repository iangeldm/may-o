import { ImageResponse } from "next/og"
import { BrandOrb } from "@/components/seo/brand-orb"
import { SITE } from "@/config/site"

// Imagen al compartir un enlace. Next.js la sirve en /opengraph-image.
export const size = { width: SITE.seo.imageWidth, height: SITE.seo.imageHeight }
export const contentType = "image/png"
export const alt = SITE.seo.imageAlt

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 72,
        padding: "0 96px",
        background: SITE.seo.themeColor.dark,
        color: "#f2f2f2"
      }}
    >
      <BrandOrb size={300} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 108, fontWeight: 700, letterSpacing: -3 }}>
          {SITE.brand.name}
        </div>
        <div style={{ fontSize: 40, color: "#a3a3a3", maxWidth: 620 }}>
          {SITE.brand.tagline}
        </div>
      </div>
    </div>,
    size
  )
}
