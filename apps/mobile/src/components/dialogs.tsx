import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet, TextInput } from "react-native"
import { IS_PHONE_OS, RADIUS, TOUCH, sans, useTheme } from "@/theme"
import { Dialog } from "./ui/dialog"
import { Text } from "./ui/text"

type Tone = "primary" | "danger" | "plain"

/** Botón de los cuadros de diálogo: principal, peligro o sin fondo (36px). */
export function DialogButton({
  tone = "plain",
  disabled = false,
  onPress,
  children
}: {
  tone?: Tone
  disabled?: boolean
  onPress: () => void
  children: string
}) {
  const { colors, scheme } = useTheme()
  const background = {
    primary: colors.foreground,
    danger: colors.destructive,
    plain: "transparent"
  }[tone]
  const color = {
    primary: colors.background,
    danger: scheme === "dark" ? "#000000" : "#ffffff",
    plain: colors.mutedForeground
  }[tone]

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor:
            tone === "plain" && pressed ? colors.muted : background,
          opacity: disabled ? 0.6 : pressed && tone !== "plain" ? 0.85 : 1
        }
      ]}
    >
      <Text
        variant="label"
        style={{ color }}
      >
        {children}
      </Text>
    </Pressable>
  )
}

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Texto del botón rojo ("Eliminar", "Retirar"…). */
  confirmLabel: string
  /** Hace la acción; devuelve el error, si hubo (el cuadro sigue abierto). */
  onConfirm: () => Promise<string | undefined | void>
}

/** Confirmación de algo que no se deshace: título, explicación y botón rojo. */
export function ConfirmDialog({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  onConfirm
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function close() {
    setError("")
    onClose()
  }

  async function confirm() {
    setBusy(true)
    const failure = await onConfirm()
    setBusy(false)
    if (failure) return setError(failure)
    close()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      maxWidth={384}
      footer={
        <>
          <DialogButton onPress={close}>Cancelar</DialogButton>
          <DialogButton
            tone="danger"
            disabled={busy}
            onPress={confirm}
          >
            {confirmLabel}
          </DialogButton>
        </>
      }
    >
      <Text
        variant="small"
        tone="muted"
        style={styles.copy}
      >
        {children}
      </Text>
      {error ? (
        <Text
          variant="small"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </Dialog>
  )
}

interface RenameDialogProps {
  open: boolean
  onClose: () => void
  title: string
  /** Lo que se renombra, para lectores de pantalla. */
  label: string
  value: string
  maxLength: number
  /** Guarda el nombre nuevo; devuelve el error, si hubo. */
  onSave: (value: string) => Promise<string | undefined>
}

/**
 * Cambiar el nombre de algo: un campo, Cancelar y Guardar. Se monta al
 * abrirlo (así empieza con el nombre actual).
 */
export function RenameDialog({
  open,
  onClose,
  title,
  label,
  value,
  maxLength,
  onSave
}: RenameDialogProps) {
  const { colors } = useTheme()
  const [text, setText] = useState(value)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [focused, setFocused] = useState(false)

  function close() {
    setError("")
    onClose()
  }

  async function save() {
    setSaving(true)
    const failure = await onSave(text)
    setSaving(false)
    if (failure) return setError(failure)
    close()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      maxWidth={384}
      footer={
        <>
          <DialogButton onPress={close}>Cancelar</DialogButton>
          <DialogButton
            tone="primary"
            disabled={saving}
            onPress={save}
          >
            Guardar
          </DialogButton>
        </>
      }
    >
      <TextInput
        accessibilityLabel={label}
        value={text}
        onChangeText={setText}
        maxLength={maxLength}
        autoFocus
        selectTextOnFocus
        returnKeyType="done"
        onSubmitEditing={save}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          styles.input,
          {
            color: colors.foreground,
            backgroundColor: focused ? colors.muted : colors.sidebar
          }
        ]}
      />
      {error ? (
        <Text
          variant="small"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    paddingHorizontal: 16,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  copy: { lineHeight: 22 },
  input: {
    minHeight: TOUCH,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    fontFamily: sans(400),
    fontSize: IS_PHONE_OS ? 17 : 14
  }
})
