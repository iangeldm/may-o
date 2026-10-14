import { ImageResponse } from "next/og"
import { BrandOrb } from "@/components/seo/brand-orb"
import { SITE } from "@/config/site"

// Ícono de inicio en iPhone y iPad. Next.js lo sirve en /apple-icon.
export const size = { width: 180, height: 180 }
export const contentType = "image/png"

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: SITE.seo.themeColor.dark
      }}
    >
      <BrandOrb size={104} />
    </div>,
    size
  )
}
