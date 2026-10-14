import type { LucideIcon } from "lucide-react-native"
import { type Palette, useTheme } from "@/theme"

/** Un ícono de Lucide con el color del tema (16px como `size-4`). */
export function Icon({
  icon: Glyph,
  size = 16,
  color = "foreground",
  strokeWidth = 2
}: {
  icon: LucideIcon
  size?: number
  color?: keyof Omit<Palette, "series" | "orb"> | (string & {})
  strokeWidth?: number
}) {
  const { colors } = useTheme()
  const resolved =
    color in colors
      ? (colors[color as keyof Palette] as string)
      : (color as string)
  return (
    <Glyph
      size={size}
      color={resolved}
      strokeWidth={strokeWidth}
    />
  )
}
