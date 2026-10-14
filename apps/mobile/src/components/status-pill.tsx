import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { RADIUS, alpha, useTheme } from "@/theme"
import { Text } from "./ui/text"

/** verde = listo, ámbar = falta algo, rojo = falló, azul = información. */
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral"

/**
 * Insignia de estado ("Conectado", "Instalada"…) con un punto de color o un
 * ícono (web: components/status-pill.tsx).
 */
export function StatusPill({
  tone,
  icon,
  children
}: {
  tone: StatusTone
  /** En lugar del punto. */
  icon?: ReactNode
  children: ReactNode
}) {
  const { colors } = useTheme()
  const color = {
    success: colors.success,
    warning: colors.warning,
    danger: colors.destructive,
    info: colors.info,
    neutral: colors.mutedForeground
  }[tone]
  const background =
    tone === "neutral"
      ? colors.muted
      : alpha(color, tone === "danger" ? 0.1 : 0.12)

  return (
    <View style={[styles.pill, { backgroundColor: background }]}>
      {icon ?? <View style={[styles.dot, { backgroundColor: color }]} />}
      <Text
        variant="caption"
        style={{ color }}
        numberOfLines={1}
      >
        {children}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  dot: { width: 6, height: 6, borderRadius: 3 }
})
