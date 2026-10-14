import type { ReactNode } from "react"
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  Text,
  type ViewStyle
} from "react-native"
import { IS_PHONE_OS, RADIUS, TOUCH, alpha, sans, useTheme } from "@/theme"

/*
 * El botón de la web (may-o/src/components/ui/button.tsx): mismas variantes y
 * tamaños. Al presionar baja 1px (`active:translate-y-px`). En el teléfono
 * cada tamaño sube un escalón y el área de toque llega a 44/48 con `hitSlop`.
 */

type Variant =
  "default" | "outline" | "secondary" | "ghost" | "destructive" | "link"
type Size =
  "default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg"

const HEIGHT: Record<Size, number> = IS_PHONE_OS
  ? {
      default: 40,
      xs: 30,
      sm: 34,
      lg: 48,
      icon: 40,
      "icon-xs": 30,
      "icon-sm": 34,
      "icon-lg": 48
    }
  : {
      default: 32,
      xs: 24,
      sm: 28,
      lg: 36,
      icon: 32,
      "icon-xs": 24,
      "icon-sm": 28,
      "icon-lg": 36
    }

interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  variant?: Variant
  size?: Size
  loading?: boolean
  style?: StyleProp<ViewStyle>
  /** Texto o íconos; el texto toma el color de la variante. */
  children?: ReactNode
  label?: string
}

export function Button({
  variant = "default",
  size = "default",
  loading = false,
  disabled,
  style,
  children,
  label,
  ...props
}: ButtonProps) {
  const { colors } = useTheme()
  const isIcon = size.startsWith("icon")
  const height = HEIGHT[size]
  // Lo que falta para el toque mínimo, repartido arriba y abajo.
  const slop = Math.max(0, Math.ceil((TOUCH - height) / 2))

  const look: Record<Variant, { bg: string; fg: string; pressed: string }> = {
    default: {
      bg: colors.foreground,
      fg: colors.background,
      pressed: alpha(colors.foreground, 0.8)
    },
    outline: {
      bg: colors.background,
      fg: colors.foreground,
      pressed: colors.muted
    },
    secondary: {
      bg: colors.muted,
      fg: colors.foreground,
      pressed: colors.border
    },
    ghost: { bg: "transparent", fg: colors.foreground, pressed: colors.muted },
    destructive: {
      bg: alpha(colors.destructive, 0.1),
      fg: colors.destructive,
      pressed: alpha(colors.destructive, 0.2)
    },
    link: { bg: "transparent", fg: colors.foreground, pressed: "transparent" }
  }
  const { bg, fg, pressed } = look[variant]
  const off = disabled || loading

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(off), busy: loading }}
      disabled={off}
      hitSlop={slop || undefined}
      style={({ pressed: isPressed }) => [
        styles.base,
        {
          // Mínimo, no fijo: con el texto grande del sistema el botón crece.
          minHeight: height,
          minWidth: isIcon ? height : undefined,
          paddingHorizontal: isIcon ? 0 : size === "xs" ? 8 : 10,
          backgroundColor: isPressed ? pressed : bg,
          borderRadius:
            size === "xs" || size === "icon-xs" ? RADIUS.md : RADIUS.lg,
          opacity: off ? 0.5 : 1,
          transform: [{ translateY: isPressed ? 1 : 0 }]
        },
        variant === "outline" && {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border
        },
        style
      ]}
      {...props}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={fg}
        />
      )}
      {typeof children === "string" ? (
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.6}
          style={{
            color: fg,
            fontFamily: sans(500),
            fontSize: (size === "xs" ? 12 : 14) + (IS_PHONE_OS ? 1 : 0),
            textDecorationLine: variant === "link" ? "underline" : "none"
          }}
        >
          {children}
        </Text>
      ) : (
        children
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6
  }
})
