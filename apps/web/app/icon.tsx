import { ImageResponse } from "next/og"
import { BrandOrb } from "@/components/seo/brand-orb"
import { SITE } from "@/config/site"

// Ícono de la app (pestaña, manifest y JSON-LD). Next.js lo sirve en /icon.
export const size = { width: 512, height: 512 }
export const contentType = "image/png"

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 112,
        background: SITE.seo.themeColor.dark
      }}
    >
      <BrandOrb size={300} />
    </div>,
    size
  )
}
