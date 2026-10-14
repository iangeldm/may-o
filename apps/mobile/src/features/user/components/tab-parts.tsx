import { type ReactNode, useState } from "react"
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native"
import { FormMessage } from "@/components/form"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { IS_PHONE_OS, RADIUS, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"

/*
 * Piezas comunes de las pestañas (web: tab-status.tsx, auto-save-switch.tsx).
 */

/** Una sección de una pestaña: título, descripción y su contenido. */
export function TabSection({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <View style={styles.section}>
      <View>
        <Text
          accessibilityRole="header"
          style={{
            fontFamily: sans(600),
            fontSize: IS_PHONE_OS ? 16 : 14,
            lineHeight: IS_PHONE_OS ? 22 : 20
          }}
        >
          {title}
        </Text>
        {description ? (
          <Text
            variant="small"
            tone="muted"
            style={styles.description}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** Un texto en el estante cuando no hay nada que mostrar. */
export function TabEmpty({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.empty, { backgroundColor: colors.sidebar }]}>
      <Text
        variant="small"
        tone="muted"
      >
        {children}
      </Text>
    </View>
  )
}

export function TabLoading({ children = "Cargando…" }: { children?: string }) {
  const { colors } = useTheme()
  return (
    <View style={styles.loading}>
      <ActivityIndicator
        size="small"
        color={colors.mutedForeground}
      />
      <Text
        variant="small"
        tone="muted"
      >
        {children}
      </Text>
    </View>
  )
}

/** Una fila con interruptor en el estante: título, pista y el switch. */
export function SwitchRow({
  label,
  hint,
  on,
  onToggle
}: {
  label: string
  hint: string
  on: boolean
  onToggle: () => void
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={onToggle}
      style={[styles.switchRow, { backgroundColor: colors.sidebar }]}
    >
      <View style={styles.flex}>
        <Text variant="label">{label}</Text>
        <Text
          variant="xs"
          tone="muted"
        >
          {hint}
        </Text>
      </View>
      <Switch on={on} />
    </Pressable>
  )
}

/** Una sección con un solo switch que se guarda al tocarlo. */
export function AutoSaveSwitch({
  title,
  label,
  hint,
  initial,
  save,
  onSaved
}: {
  title: string
  label: string
  hint: string
  initial: boolean
  save: (on: boolean) => Promise<ActionResult>
  onSaved?: () => void
}) {
  const [on, setOn] = useState(initial)
  const [result, setResult] = useState<ActionResult>({})

  async function toggle() {
    const next = !on
    setOn(next)
    const response = await save(next)
    setResult(response)
    if (response.error) setOn(!next)
    else onSaved?.()
  }

  return (
    <TabSection title={title}>
      <SwitchRow
        label={label}
        hint={hint}
        on={on}
        onToggle={toggle}
      />
      <FormMessage result={result} />
    </TabSection>
  )
}

/** Una cifra en el estante: etiqueta pequeña y el número grande. */
export function Stat({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.stat, { backgroundColor: colors.sidebar }]}>
      <Text
        variant="xs"
        tone="muted"
      >
        {label}
      </Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { gap: 16 },
  description: { marginTop: 4 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  empty: { borderRadius: RADIUS.xl, padding: 16 },
  loading: { flexDirection: "row", alignItems: "center", gap: 8 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderRadius: RADIUS.xl,
    padding: 16
  },
  stat: {
    flexGrow: 1,
    flexBasis: 120,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  statValue: {
    marginTop: 4,
    fontFamily: sans(600),
    fontSize: 18,
    lineHeight: 24
  }
})
