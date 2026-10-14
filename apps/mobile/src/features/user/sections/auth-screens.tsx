import { useState } from "react"
import { Linking, Pressable, StyleSheet, View } from "react-native"
import {
  ArrowRightIcon,
  CheckIcon,
  LockIcon,
  MailIcon,
  UserIcon
} from "lucide-react-native"
import { AuthField, FormMessage } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { RADIUS, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import { signIn, signInWithGoogle, signUp } from "../api/auth"
import { AuthShell, GoogleIcon, OrWithEmail } from "../components/auth-shell"

/** "Continuar con Google" (alto de 48px en el estante). */
function GoogleButton({
  onResult
}: {
  onResult: (result: ActionResult) => void
}) {
  const { colors } = useTheme()
  const [busy, setBusy] = useState(false)

  async function go() {
    setBusy(true)
    onResult(await signInWithGoogle())
    setBusy(false)
  }

  return (
    <Button
      variant="ghost"
      loading={busy}
      onPress={go}
      style={[styles.tall, { backgroundColor: colors.sidebar }]}
    >
      <GoogleIcon />
      <Text variant="label">Continuar con Google</Text>
    </Button>
  )
}

function SubmitButton({
  busy,
  onPress,
  children
}: {
  busy: boolean
  onPress: () => void
  children: string
}) {
  return (
    <Button
      loading={busy}
      onPress={onPress}
      style={[styles.tall, styles.submit]}
    >
      <Text
        variant="label"
        tone="inverse"
      >
        {children}
      </Text>
      <Icon
        icon={ArrowRightIcon}
        color="background"
      />
    </Button>
  )
}

export function SignIn() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    setResult(await signIn({ email, password }))
    setBusy(false)
  }

  return (
    <AuthShell
      title="Bienvenido de nuevo"
      subtitle="Tus conversaciones y tus modelos te esperan."
      other={{
        question: "¿No tienes cuenta?",
        label: "Crear cuenta",
        href: SITE.routes.signUp
      }}
    >
      <GoogleButton onResult={setResult} />
      <OrWithEmail />
      <View style={styles.form}>
        <AuthField
          label="Correo"
          icon={MailIcon}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="tu@correo.com"
        />
        <AuthField
          label="Contraseña"
          icon={LockIcon}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          placeholder="Tu contraseña"
          onSubmitEditing={submit}
        />
        <FormMessage result={result} />
        <SubmitButton
          busy={busy}
          onPress={submit}
        >
          Iniciar sesión
        </SubmitButton>
      </View>
    </AuthShell>
  )
}

export function SignUp() {
  const { colors } = useTheme()
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    setResult(await signUp({ fullName, email, password, acceptTerms }))
    setBusy(false)
  }

  const legal = (path: string, label: string) => (
    <Text
      variant="small"
      style={styles.legalLink}
      onPress={() => Linking.openURL(`${SITE.site.url}${path}`)}
    >
      {label}
    </Text>
  )

  return (
    <AuthShell
      title="Crea tu cuenta"
      subtitle="Guarda tus conversaciones y úsalas desde cualquier equipo."
      other={{
        question: "¿Ya tienes cuenta?",
        label: "Iniciar sesión",
        href: SITE.routes.signIn
      }}
    >
      <GoogleButton onResult={setResult} />
      <OrWithEmail />
      <View style={styles.form}>
        <AuthField
          label="Nombre"
          icon={UserIcon}
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
          placeholder="Cómo quieres que te llamemos"
        />
        <AuthField
          label="Correo"
          icon={MailIcon}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          placeholder="tu@correo.com"
        />
        <AuthField
          label="Contraseña"
          icon={LockIcon}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          placeholder={`Mínimo ${SITE.limits.account.passwordMinLength} caracteres`}
        />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptTerms }}
          onPress={() => setAcceptTerms(!acceptTerms)}
          style={styles.terms}
        >
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: acceptTerms ? colors.foreground : colors.muted
              }
            ]}
          >
            {acceptTerms && (
              <Icon
                icon={CheckIcon}
                size={14}
                color="background"
              />
            )}
          </View>
          <Text
            variant="small"
            tone="muted"
            style={styles.termsText}
          >
            Tengo {SITE.legal.minAge} años o más, acepto los{" "}
            {legal(SITE.routes.legal.terms, "Términos y condiciones")} y la{" "}
            {legal(
              SITE.routes.legal.privacy,
              "Política de tratamiento de datos"
            )}{" "}
            y autorizo el tratamiento de mis datos.
          </Text>
        </Pressable>

        <FormMessage result={result} />
        <SubmitButton
          busy={busy}
          onPress={submit}
        >
          Crear cuenta
        </SubmitButton>
      </View>
    </AuthShell>
  )
}

const styles = StyleSheet.create({
  tall: { height: 48, borderRadius: RADIUS.xl, width: "100%" },
  submit: { marginTop: 8 },
  form: { gap: 16 },
  terms: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 4
  },
  checkbox: {
    width: 20,
    height: 20,
    marginTop: 2,
    borderRadius: RADIUS.sm,
    alignItems: "center",
    justifyContent: "center"
  },
  termsText: { flex: 1, lineHeight: 22 },
  legalLink: { textDecorationLine: "underline", fontFamily: sans(500) }
})
