import type { ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href } from "expo-router"
import {
  KeyRoundIcon,
  type LucideIcon,
  MessagesSquareIcon,
  ShuffleIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path } from "react-native-svg"
import { Orb } from "@/components/orb"
import { Icon } from "@/components/ui/icon"
import { LinkButton } from "@/components/ui/link-button"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { FONTS, LAYOUT, RADIUS, TYPE, useTheme } from "@/theme"

// Lo que es May-O, en tres datos (los mismos de la web).
const FACTS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: ShuffleIcon,
    title: "Muchos modelos",
    text: "Los gratuitos de OpenRouter o los de tus claves."
  },
  {
    icon: MessagesSquareIcon,
    title: "Texto y voz",
    text: "Escríbele o háblale, en el mismo lugar."
  },
  {
    icon: KeyRoundIcon,
    title: "Tus claves, seguras",
    text: "Solo las usa el servidor; nunca vuelven a la app."
  }
]

interface AuthShellProps {
  title: string
  subtitle: string
  /** La otra página de acceso ("¿No tienes cuenta?" → "Crear cuenta"). */
  other: { question: string; label: string; href: string }
  children: ReactNode
}

/**
 * Marco del acceso. En pantallas anchas, a la izquierda, el panel de May-O
 * (orbe, promesa y tres datos); en el teléfono, solo el formulario con un
 * orbe pequeño.
 */
export function AuthShell({
  title,
  subtitle,
  other,
  children
}: AuthShellProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const wide = width >= LAYOUT.lg

  return (
    <View
      style={[
        styles.main,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: insets.bottom
        },
        wide && styles.mainWide
      ]}
    >
      {wide && (
        <View style={[styles.aside, { backgroundColor: colors.sidebar }]}>
          <Text variant="wordmark">{SITE.brand.name}</Text>
          <View style={styles.asideCenter}>
            <Orb size={Math.min(width * 0.25, 340)} />
            <Text
              style={[
                TYPE.authTitle,
                {
                  fontSize: 44,
                  lineHeight: 46,
                  textAlign: "center",
                  marginTop: -24
                }
              ]}
            >
              Muchos modelos, una sola conversación.
            </Text>
            <Text
              tone="muted"
              style={styles.asideText}
            >
              Tu asistente de IA por texto y por voz, con modelos gratuitos o
              tus propias claves.
            </Text>
          </View>
          <View style={styles.facts}>
            {FACTS.map(({ icon, title: factTitle, text }) => (
              <View
                key={factTitle}
                style={styles.fact}
              >
                <View
                  style={[
                    styles.factIcon,
                    { backgroundColor: colors.background }
                  ]}
                >
                  <Icon icon={icon} />
                </View>
                <Text variant="label">{factTitle}</Text>
                <Text
                  variant="xs"
                  tone="muted"
                >
                  {text}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.formSide}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text
              variant="wordmark"
              style={wide && styles.invisible}
            >
              {SITE.brand.name}
            </Text>
            <View style={styles.otherRow}>
              {width >= 640 && (
                <Text
                  variant="small"
                  tone="muted"
                >
                  {other.question}
                </Text>
              )}
              <LinkButton
                href={other.href as Href}
                replace
                style={({ pressed }) => [
                  styles.otherLink,
                  pressed && { backgroundColor: colors.muted }
                ]}
              >
                <Text variant="label">{other.label}</Text>
              </LinkButton>
            </View>
          </View>

          <View style={styles.form}>
            {!wide && (
              <View style={styles.smallOrb}>
                <Orb size={64} />
              </View>
            )}
            <Text
              accessibilityRole="header"
              variant="authTitle"
            >
              {title}
            </Text>
            <Text
              tone="muted"
              style={styles.subtitle}
            >
              {subtitle}
            </Text>
            <View style={styles.children}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

/** El separador "o con tu correo". */
export function OrWithEmail() {
  return (
    <Text
      variant="caption"
      tone="muted"
      style={styles.or}
    >
      o con tu correo
    </Text>
  )
}

/** El logo de Google en sus cuatro colores. */
export function GoogleIcon() {
  return (
    <Svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
    >
      <Path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
      />
      <Path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
      />
      <Path
        fill="#FBBC05"
        d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <Path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
      />
    </Svg>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  main: { flex: 1 },
  mainWide: { flexDirection: "row", padding: 12 },
  aside: {
    flex: 1.05,
    borderRadius: RADIUS.frame,
    padding: 40,
    overflow: "hidden"
  },
  asideCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40
  },
  asideText: { marginTop: 16, maxWidth: 384, textAlign: "center" },
  facts: { flexDirection: "row", gap: 24 },
  fact: { flex: 1, gap: 8 },
  factIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4
  },
  formSide: { flexGrow: 1, paddingHorizontal: 16, paddingVertical: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16
  },
  invisible: { opacity: 0 },
  otherRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  otherLink: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  form: {
    flex: 1,
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    justifyContent: "center",
    paddingVertical: 48
  },
  smallOrb: { marginBottom: 32 },
  subtitle: { marginTop: 12 },
  children: { marginTop: 40, gap: 20 },
  or: { textAlign: "center", fontFamily: FONTS.medium }
})
