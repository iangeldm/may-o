import { Switch as NativeSwitch, StyleSheet, View } from "react-native"
import { IS_PHONE_OS, alpha, useTheme } from "@/theme"

/**
 * El interruptor de la web (components/switch.tsx): tinta encendido, gris
 * apagado. Solo se dibuja: quien lo usa pone el `Pressable` (toda la fila).
 * En el teléfono es el del sistema (iOS y Material), con los colores de May-O.
 */
export function Switch({ on }: { on: boolean }) {
  const { colors } = useTheme()
  const off = alpha(colors.mutedForeground, 0.3)

  if (IS_PHONE_OS) {
    return (
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <NativeSwitch
          value={on}
          trackColor={{ true: colors.foreground, false: off }}
          thumbColor={colors.background}
          ios_backgroundColor={off}
        />
      </View>
    )
  }

  return (
    <View
      style={[styles.track, { backgroundColor: on ? colors.foreground : off }]}
    >
      <View
        style={[
          styles.knob,
          {
            backgroundColor: colors.background,
            transform: [{ translateX: on ? 14 : 0 }]
          }
        ]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  track: { width: 32, height: 18, borderRadius: 9, padding: 2 },
  knob: { width: 14, height: 14, borderRadius: 7 }
})
