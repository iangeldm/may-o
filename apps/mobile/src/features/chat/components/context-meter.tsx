import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Svg, { Circle } from "react-native-svg"
import { Dialog } from "@/components/ui/dialog"
import { Text } from "@/components/ui/text"
import { formatCost, formatTokens } from "@/libs/format"
import { RADIUS, alpha, sans, useTheme } from "@/theme"
import { summarizeUsage } from "../libs/usage"
import type { ChatMessage } from "../types"

/** Contexto usado y costo de la conversación; tocarlo abre el detalle. */
export function ContextMeter({
  messages,
  maxTokens
}: {
  messages: ChatMessage[]
  maxTokens: number
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const usage = summarizeUsage(messages, maxTokens)
  const { used, percent, cost } = usage

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Contexto: ${formatTokens(used)} de ${formatTokens(maxTokens)}. Costo: ${formatCost(cost)}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.pill,
          { backgroundColor: pressed ? colors.muted : colors.sidebar }
        ]}
      >
        <Ring
          percent={percent}
          color={colors.foreground}
        />
        <Text variant="caption">
          {formatTokens(used)}
          <Text
            variant="caption"
            tone="muted"
          >
            {" "}
            / {formatTokens(maxTokens)}
          </Text>
        </Text>
        <View
          style={[
            styles.divider,
            { backgroundColor: alpha(colors.mutedForeground, 0.3) }
          ]}
        />
        <Text
          variant="caption"
          tone={cost > 0 ? "default" : "muted"}
        >
          {formatCost(cost)}
        </Text>
      </Pressable>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Contexto"
        description={`${Math.round(percent * 100)}% usado`}
        maxWidth={320}
      >
        <View style={[styles.bar, { backgroundColor: colors.muted }]}>
          <View
            style={[
              styles.fill,
              {
                backgroundColor: colors.foreground,
                width: `${Math.max(percent * 100, used > 0 ? 2 : 0)}%`
              }
            ]}
          />
        </View>
        <Text
          variant="xs"
          tone="muted"
        >
          {formatTokens(used)} de {formatTokens(maxTokens)} tokens
        </Text>

        <View style={styles.grid}>
          <Stat
            label="Entrada"
            value={formatTokens(usage.input)}
          />
          <Stat
            label="Salida"
            value={formatTokens(usage.output)}
          />
          <Stat
            label="Razonamiento"
            value={formatTokens(usage.reasoning)}
          />
          <Stat
            label="Toda la charla"
            value={formatTokens(usage.totalTokens)}
          />
        </View>

        <View style={[styles.cost, { backgroundColor: colors.sidebar }]}>
          <Text
            variant="xs"
            tone="muted"
          >
            Costo de la conversación
          </Text>
          <Text style={styles.costValue}>{formatCost(cost)}</Text>
        </View>
        {usage.hasUnknownCost && (
          <Text
            variant="xs"
            tone="muted"
          >
            Algún modelo no informa su precio: el costo real puede ser mayor.
          </Text>
        )}
      </Dialog>
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.stat, { backgroundColor: colors.sidebar }]}>
      <Text
        variant="xs"
        tone="muted"
      >
        {label}
      </Text>
      <Text style={styles.costValue}>{value}</Text>
    </View>
  )
}

/** Anillo que se llena según el contexto usado (0 a 1). */
function Ring({ percent, color }: { percent: number; color: string }) {
  const radius = 6
  const circumference = 2 * Math.PI * radius

  return (
    <Svg
      width={14}
      height={14}
      viewBox="0 0 16 16"
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={8}
        cy={8}
        r={radius}
        fill="none"
        stroke={color}
        strokeOpacity={0.2}
        strokeWidth={2.5}
      />
      <Circle
        cx={8}
        cy={8}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - percent)}
      />
    </Svg>
  )
}

const styles = StyleSheet.create({
  pill: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12
  },
  divider: { width: StyleSheet.hairlineWidth * 2, height: 12 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: {
    width: "48%",
    flexGrow: 1,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  cost: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: RADIUS.xl,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  costValue: { fontFamily: sans(600), fontSize: 14, lineHeight: 20 }
})
