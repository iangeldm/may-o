import { Text as NativeText, type TextProps } from "react-native"
import { type Palette, TYPE, useTheme } from "@/theme"

type Variant = keyof typeof TYPE
type Tone =
  | "default"
  | "muted"
  | "destructive"
  | "warning"
  | "success"
  | "info"
  | "inverse"

interface Props extends TextProps {
  variant?: Variant
  tone?: Tone
}

function toneColor(colors: Palette, tone: Tone): string {
  switch (tone) {
    case "muted":
      return colors.mutedForeground
    case "inverse":
      return colors.background
    case "default":
      return colors.foreground
    default:
      return colors[tone]
  }
}

// Crece con el tamaño de texto del sistema hasta el doble: más allá, la
// interfaz deja de caber y se corta en vez de ayudar.
const MAX_SCALE = 2

/** Texto con la escala de DESIGN.md y el color del tema. */
export function Text({
  variant = "body",
  tone = "default",
  style,
  ...props
}: Props) {
  const { colors } = useTheme()
  return (
    <NativeText
      maxFontSizeMultiplier={MAX_SCALE}
      style={[TYPE[variant], { color: toneColor(colors, tone) }, style]}
      {...props}
    />
  )
}
