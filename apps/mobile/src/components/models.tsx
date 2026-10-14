import { StyleSheet, View } from "react-native"
import { ShuffleIcon } from "lucide-react-native"
import Svg, { Rect } from "react-native-svg"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { RADIUS, sans, useTheme } from "@/theme"
import { Icon } from "./ui/icon"
import { Text } from "./ui/text"

/**
 * La firma de un modelo: su inicial en un cuadro lavado (el automático, con
 * el ícono de mezclar). Los logos de las marcas llegan en una fase siguiente.
 */
export function ModelMark({
  modelId,
  provider,
  size = 20
}: {
  modelId: string
  provider: string
  size?: number
}) {
  const { colors } = useTheme()
  const isAuto = modelId === DEFAULT_MODEL.id

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.mark,
        { width: size, height: size, backgroundColor: colors.muted }
      ]}
    >
      {isAuto ? (
        <Icon
          icon={ShuffleIcon}
          size={Math.round(size * 0.6)}
        />
      ) : (
        <Text
          style={{
            fontFamily: sans(700),
            fontSize: Math.round(size * 0.5),
            lineHeight: Math.round(size * 0.6)
          }}
        >
          {(provider.charAt(0) || "?").toUpperCase()}
        </Text>
      )}
    </View>
  )
}

/** Las tres barras del esfuerzo de razonamiento (`level` de 1 a 3). */
export function EffortMeter({
  level,
  color
}: {
  level: number
  color: string
}) {
  return (
    <Svg
      width={14}
      height={14}
      viewBox="0 0 14 14"
    >
      {[0, 1, 2].map((bar) => (
        <Rect
          key={bar}
          x={1 + bar * 4.5}
          y={9 - bar * 3.5}
          width={3}
          height={4 + bar * 3.5}
          rx={1}
          fill={color}
          opacity={bar < level ? 1 : 0.25}
        />
      ))}
    </Svg>
  )
}

const styles = StyleSheet.create({
  mark: {
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center"
  }
})
