import type { ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native"
import { XIcon } from "lucide-react-native"
import {
  KEYBOARD_BEHAVIOR,
  OVERLAY_SHADOW,
  RADIUS,
  useCompact,
  useTheme
} from "@/theme"
import { Icon } from "./icon"
import { Sheet } from "./sheet"
import { Text } from "./text"

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  /** Los botones de abajo, a la derecha. */
  footer?: ReactNode
  /** Ancho máximo (la web usa `sm:max-w-md` = 448). */
  maxWidth?: number
  /** Ocupa casi toda la altura (p. ej. Configuración). */
  tall?: boolean
  /** Sin relleno ni scroll propio: el contenido lo maneja (Configuración). */
  bare?: boolean
}

/**
 * El diálogo de la web: tarjeta flotante sobre un velo negro al 40%. Se cierra
 * con la X, tocando fuera o con "atrás" en Android. En el teléfono es una hoja
 * que sube desde abajo, con los botones a lo ancho y el principal arriba (al
 * alcance del pulgar).
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidth = 448,
  tall = false,
  bare = false
}: DialogProps) {
  const { colors } = useTheme()
  const compact = useCompact()

  if (compact) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        description={description}
        tall={tall}
        bare={bare}
        footer={
          footer ? <View style={styles.stackedFooter}>{footer}</View> : null
        }
      >
        {children}
      </Sheet>
    )
  }

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={KEYBOARD_BEHAVIOR}
        style={styles.backdrop}
      >
        <Pressable
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, styles.veil]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            OVERLAY_SHADOW,
            {
              maxWidth,
              backgroundColor: colors.popover,
              height: tall ? "90%" : undefined,
              padding: bare ? 0 : 24
            }
          ]}
        >
          <View style={[styles.header, bare && styles.bareHeader]}>
            <View style={styles.titles}>
              <Text
                variant="dialogTitle"
                accessibilityRole="header"
              >
                {title}
              </Text>
              {description ? (
                <Text
                  variant="small"
                  tone="muted"
                >
                  {description}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [
                styles.close,
                pressed && { backgroundColor: colors.muted }
              ]}
            >
              <Icon
                icon={XIcon}
                color="mutedForeground"
              />
            </Pressable>
          </View>
          {bare ? (
            children
          ) : children ? (
            <ScrollView
              style={tall ? styles.fill : undefined}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : null}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16
  },
  veil: { backgroundColor: "rgba(0,0,0,0.4)" },
  card: {
    width: "100%",
    maxHeight: "90%",
    borderRadius: RADIUS.xl,
    gap: 16,
    overflow: "hidden"
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  bareHeader: { paddingHorizontal: 24, paddingTop: 20 },
  titles: { flex: 1, gap: 4 },
  close: {
    width: 28,
    height: 28,
    marginTop: -2,
    marginRight: -8,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  fill: { flex: 1 },
  body: { gap: 16 },
  // El principal (el último) queda arriba y todos a lo ancho.
  stackedFooter: { flexDirection: "column-reverse", gap: 8 },
  footer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: 8
  }
})
