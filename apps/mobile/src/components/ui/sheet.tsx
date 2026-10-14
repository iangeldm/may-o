import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useState
} from "react"
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import {
  KEYBOARD_BEHAVIOR,
  OVERLAY_SHADOW,
  alpha,
  useReducedMotion,
  useTheme
} from "@/theme"
import { Text } from "./text"

/*
 * La hoja que sube desde abajo: así se ven en el teléfono los diálogos y los
 * menús de la web (como en ChatGPT y Claude). Asa arriba; se cierra
 * arrastrándola hacia abajo, tocando fuera, con "atrás" en Android o con el
 * gesto de escape de VoiceOver.
 */

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  children?: ReactNode
  /** Abajo, fijo bajo el contenido (los botones del diálogo). */
  footer?: ReactNode
  /** Casi toda la pantalla (elegir modelo, Configuración de batalla). */
  tall?: boolean
  /** Sin scroll propio: el contenido lo maneja (listas largas). */
  bare?: boolean
  /**
   * Cuando terminó de bajar. iOS no presenta otro modal mientras uno se va:
   * lo que abre otra hoja (un menú que abre "Renombrar") espera a esto.
   */
  onClosed?: () => void
}

// Lo que hay que arrastrar (o la velocidad) para que se cierre.
const CLOSE_DISTANCE = 96
const CLOSE_VELOCITY = 1.2
const DURATION = 260

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  tall = false,
  bare = false,
  onClosed
}: SheetProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const reduced = useReducedMotion()
  const [mounted, setMounted] = useState(open)
  const [progress] = useState(() => new Animated.Value(0))
  const [drag] = useState(() => new Animated.Value(0))

  const closed = useEffectEvent(() => onClosed?.())

  // Se monta al abrir y se desmonta cuando termina de bajar.
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    if (!mounted) return
    if (open) drag.setValue(0)
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduced ? 120 : DURATION,
      easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true
    }).start(({ finished }) => {
      if (!finished || open) return
      setMounted(false)
      closed()
    })
  }, [open, mounted, progress, drag, reduced])

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_, gesture) =>
          drag.setValue(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > CLOSE_DISTANCE || gesture.vy > CLOSE_VELOCITY) {
            onClose()
          } else {
            Animated.spring(drag, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 0
            }).start()
          }
        },
        onPanResponderTerminate: () => drag.setValue(0)
      }),
    [drag, onClose]
  )

  if (!mounted) return null

  // Con "Reducir movimiento" aparece en su lugar (fundido), sin subir.
  const rise = reduced
    ? 0
    : progress.interpolate({
        inputRange: [0, 1],
        outputRange: [window.height * 0.6, 0]
      })

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={KEYBOARD_BEHAVIOR}
        style={styles.root}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.veil, { opacity: progress }]}
        >
          <Pressable
            accessibilityLabel="Cerrar"
            accessibilityRole="button"
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={onClose}
          style={[
            styles.panel,
            OVERLAY_SHADOW,
            {
              backgroundColor: colors.popover,
              maxHeight: window.height - insets.top - 24,
              height: tall ? window.height * 0.92 - insets.top : undefined,
              paddingBottom: Math.max(insets.bottom, 12),
              opacity: reduced ? progress : 1,
              transform: [{ translateY: Animated.add(rise, drag) }]
            }
          ]}
        >
          <View {...pan.panHandlers}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              accessibilityHint="También puedes deslizarla hacia abajo."
              onPress={onClose}
              style={styles.grabArea}
            >
              <View
                style={[
                  styles.grabber,
                  { backgroundColor: alpha(colors.mutedForeground, 0.45) }
                ]}
              />
            </Pressable>
            {title ? (
              <View style={styles.header}>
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
            ) : null}
          </View>

          {bare ? (
            <View style={styles.fill}>{children}</View>
          ) : children ? (
            <ScrollView
              style={tall ? styles.fill : styles.shrink}
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : null}

          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  veil: { backgroundColor: "rgba(0,0,0,0.4)" },
  panel: {
    width: "100%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: "hidden"
  },
  grabArea: {
    height: 28,
    alignItems: "center",
    justifyContent: "center"
  },
  grabber: { width: 36, height: 5, borderRadius: 3 },
  header: { gap: 4, paddingHorizontal: 20, paddingBottom: 12 },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  body: { gap: 16, paddingHorizontal: 20, paddingBottom: 16 },
  footer: { gap: 8, paddingHorizontal: 20, paddingTop: 8 }
})
