import { useState } from "react"
import {
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View
} from "react-native"
import {
  CircleAlertIcon,
  CircleCheckIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  type LucideIcon,
  TriangleAlertIcon
} from "lucide-react-native"
import { IS_PHONE_OS, RADIUS, TOUCH, alpha, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import { Icon } from "./ui/icon"
import { Text } from "./ui/text"

// En el teléfono los campos se escriben a 17 (iOS no hace zoom) y miden 44/48.
const INPUT_SIZE = IS_PHONE_OS ? 17 : 14

const TONES = {
  error: { icon: CircleAlertIcon, color: "destructive", tint: 0.1 },
  warning: { icon: TriangleAlertIcon, color: "warning", tint: 0.12 },
  message: { icon: CircleCheckIcon, color: "success", tint: 0.1 },
  info: { icon: InfoIcon, color: "info", tint: 0.1 }
} as const

/** El resultado de una acción con su color: error, advertencia, éxito o info. */
export function FormMessage({ result }: { result: ActionResult }) {
  const { colors } = useTheme()
  const tone = (["error", "warning", "message", "info"] as const).find(
    (key) => result[key]
  )
  if (!tone) return null

  const { icon, color, tint } = TONES[tone]

  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : "text"}
      accessibilityLiveRegion="polite"
      style={[styles.message, { backgroundColor: alpha(colors[color], tint) }]}
    >
      <View style={styles.messageIcon}>
        <Icon
          icon={icon}
          color={color}
        />
      </View>
      <Text
        variant="label"
        tone={color}
        style={styles.messageText}
      >
        {result[tone]}
      </Text>
    </View>
  )
}

interface FieldProps extends TextInputProps {
  label: string
  hint?: string
}

/** Campo de Configuración: etiqueta arriba e input de 40px en el estante. */
export function Field({
  label,
  hint,
  editable = true,
  multiline,
  style,
  ...props
}: FieldProps) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)

  return (
    <View style={styles.field}>
      <Text
        variant="caption"
        tone="muted"
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        editable={editable}
        multiline={multiline}
        placeholderTextColor={colors.mutedForeground}
        onFocus={(event) => {
          setFocused(true)
          props.onFocus?.(event)
        }}
        onBlur={(event) => {
          setFocused(false)
          props.onBlur?.(event)
        }}
        style={[
          styles.input,
          {
            backgroundColor: focused ? colors.muted : colors.sidebar,
            color: editable ? colors.foreground : colors.mutedForeground
          },
          multiline && styles.multiline,
          style
        ]}
        {...props}
      />
      {hint ? (
        <Text
          variant="xs"
          tone="muted"
        >
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

interface AuthFieldProps extends TextInputProps {
  label: string
  icon: LucideIcon
  /** Contraseña: oculta, con botón para verla. */
  password?: boolean
}

/**
 * Un campo del acceso: etiqueta arriba, ícono dentro y, en las contraseñas,
 * un botón para verla. Más alto (48px) que los de Configuración.
 */
export function AuthField({
  label,
  icon,
  password = false,
  ...props
}: AuthFieldProps) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(false)

  return (
    <View style={styles.field}>
      <Text
        variant="caption"
        tone="muted"
      >
        {label}
      </Text>
      <View
        style={[
          styles.authBox,
          { backgroundColor: focused ? colors.muted : colors.sidebar }
        ]}
      >
        <Icon
          icon={icon}
          color={focused ? "foreground" : "mutedForeground"}
        />
        <TextInput
          accessibilityLabel={label}
          secureTextEntry={password && !visible}
          placeholderTextColor={colors.mutedForeground}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.authInput, { color: colors.foreground }]}
          {...props}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              visible ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            onPress={() => setVisible(!visible)}
            style={({ pressed }) => [
              styles.eye,
              pressed && { backgroundColor: colors.background }
            ]}
          >
            <Icon
              icon={visible ? EyeOffIcon : EyeIcon}
              color="mutedForeground"
            />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  message: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  messageIcon: { marginTop: 2 },
  messageText: { flex: 1 },
  field: { gap: 6 },
  input: {
    minHeight: IS_PHONE_OS ? TOUCH : 40,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    fontFamily: sans(400),
    fontSize: INPUT_SIZE
  },
  multiline: {
    height: 144,
    paddingVertical: 10,
    lineHeight: 22,
    textAlignVertical: "top"
  },
  authBox: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16
  },
  authInput: {
    flex: 1,
    minHeight: 46,
    fontFamily: sans(400),
    fontSize: INPUT_SIZE
  },
  eye: {
    width: IS_PHONE_OS ? TOUCH : 32,
    height: IS_PHONE_OS ? TOUCH : 32,
    marginRight: -8,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  }
})
