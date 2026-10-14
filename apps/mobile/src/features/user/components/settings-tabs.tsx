import { useState } from "react"
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native"
import {
  ArrowUpRightIcon,
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon
} from "lucide-react-native"
import { Field, FormMessage } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { type Provider, availableProviders } from "@/libs/ai/providers"
import { useHapticsSetting } from "@/libs/haptics"
import {
  IS_PHONE_OS,
  RADIUS,
  type ThemeChoice,
  alpha,
  sans,
  useTheme
} from "@/theme"
import type { ActionResult } from "@/types/action-result"
import type { ConnectedProvider, Profile } from "@/types/profile"
import { signOut } from "../api/auth"
import {
  removeProviderKey,
  saveProviderKey,
  updateName,
  updateUsername
} from "../api/profile"
import { updateModelVisibility } from "../api/settings"
import { AutoSaveSwitch, SwitchRow, TabSection } from "./tab-parts"

const THEMES: { value: ThemeChoice; label: string; icon: typeof SunIcon }[] = [
  { value: "system", label: "Sistema", icon: MonitorIcon },
  { value: "light", label: "Claro", icon: SunIcon },
  { value: "dark", label: "Oscuro", icon: MoonIcon }
]

/** General: nombre, @usuario, correo, tema y sesión. */
export function GeneralTab({
  profile,
  onSaved
}: {
  profile: Profile
  onSaved: () => void
}) {
  const [fullName, setFullName] = useState(profile.fullName)
  const [username, setUsername] = useState(
    profile.username ? `@${profile.username}` : ""
  )
  const [nameResult, setNameResult] = useState<ActionResult>({})
  const [usernameResult, setUsernameResult] = useState<ActionResult>({})
  const [saving, setSaving] = useState<"name" | "username" | null>(null)

  async function saveName() {
    setSaving("name")
    const result = await updateName(fullName)
    setSaving(null)
    setNameResult(result)
    if (!result.error) onSaved()
  }

  async function saveUsername() {
    setSaving("username")
    const result = await updateUsername(username)
    setSaving(null)
    setUsernameResult(result)
    if (!result.error) onSaved()
  }

  return (
    <>
      <TabSection title="Perfil">
        <Field
          label="Nombre"
          value={fullName}
          onChangeText={setFullName}
          autoComplete="name"
          maxLength={SITE.limits.account.nameMaxLength}
        />
        <Field
          label="Correo"
          value={profile.email}
          editable={false}
        />
        <FormMessage result={nameResult} />
        <Button
          style={styles.end}
          loading={saving === "name"}
          onPress={saveName}
        >
          Guardar
        </Button>
      </TabSection>

      <TabSection
        title="Nombre de usuario"
        description={`Empieza con @. De ${SITE.limits.account.usernameMinLength} a ${SITE.limits.account.usernameMaxLength} letras, números o _.`}
      >
        <Field
          label="Usuario"
          value={username}
          onChangeText={setUsername}
          placeholder="@tu_usuario"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={SITE.limits.account.usernameMaxLength + 1}
        />
        <FormMessage result={usernameResult} />
        <Button
          style={styles.end}
          loading={saving === "username"}
          onPress={saveUsername}
        >
          Guardar usuario
        </Button>
      </TabSection>

      <TabSection
        title="Tema"
        description="Sistema sigue el modo de tu equipo."
      >
        <ThemeTabs />
      </TabSection>

      {IS_PHONE_OS && <HapticsSection />}

      <TabSection
        title="Sesión"
        description={`Entraste como ${profile.email}.`}
      >
        <Button
          style={styles.start}
          onPress={signOut}
        >
          Cerrar sesión
        </Button>
      </TabSection>
    </>
  )
}

/** Vibración al enviar, detener y confirmar (solo en el teléfono). */
function HapticsSection() {
  const [on, setOn] = useHapticsSetting()
  return (
    <TabSection title="Vibración">
      <SwitchRow
        label="Vibrar al tocar"
        hint="Una vibración corta al enviar, detener o elegir algo. Se guarda en este teléfono."
        on={on}
        onToggle={() => setOn(!on)}
      />
    </TabSection>
  )
}

/** Sistema, Claro u Oscuro: se guarda en el equipo. */
function ThemeTabs() {
  const { colors, choice, setChoice } = useTheme()

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Tema"
      style={[styles.segments, { backgroundColor: colors.muted }]}
    >
      {THEMES.map(({ value, label, icon }) => {
        const active = choice === value
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => setChoice(value)}
            style={[
              styles.segment,
              active && {
                backgroundColor: colors.background,
                shadowColor: "#000",
                shadowOpacity: 0.05,
                shadowRadius: 1,
                shadowOffset: { width: 0, height: 1 },
                elevation: 1
              }
            ]}
          >
            <Icon
              icon={icon}
              size={14}
              color={active ? "foreground" : "mutedForeground"}
            />
            <Text
              variant="caption"
              tone={active ? "default" : "muted"}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Proveedores: conectar cada clave (solo se muestran sus últimos 4 caracteres). */
export function ProvidersTab({
  profile,
  failedProviders,
  onSaved
}: {
  profile: Profile
  failedProviders: string[]
  onSaved: () => void
}) {
  const [openId, setOpenId] = useState<string | null>(
    profile.providers.length === 0 ? "openrouter" : null
  )
  const providers = availableProviders()
  const cloud = providers.filter(
    (provider) => provider.kind === "gateway" || provider.kind === "cloud"
  )
  const voice = providers.filter((provider) => provider.kind === "voice")

  function renderRow(provider: Provider) {
    return (
      <ProviderRow
        key={provider.id}
        provider={provider}
        connected={profile.providers.find((item) => item.id === provider.id)}
        failing={failedProviders.includes(provider.id)}
        open={openId === provider.id}
        onToggle={() => setOpenId(openId === provider.id ? null : provider.id)}
        onSaved={onSaved}
      />
    )
  }

  return (
    <>
      <AutoSaveSwitch
        title="Modelos de OpenRouter"
        label="Mostrar también los modelos de pago"
        hint="Usan los créditos de tu cuenta de OpenRouter. Apagado, solo ves los gratuitos."
        initial={profile.showPaidModels}
        save={updateModelVisibility}
        onSaved={onSaved}
      />

      <TabSection
        title="En la nube"
        description="Usa tu propia clave de cada servicio. Los modelos de pago gastan el saldo de tu cuenta en ese servicio."
      >
        <View style={styles.rows}>{cloud.map(renderRow)}</View>
      </TabSection>
      <TabSection
        title="Voces"
        description="Para que la IA responda hablando con voces realistas. Las voces de OpenAI usan tu clave de OpenAI."
      >
        <View style={styles.rows}>{voice.map(renderRow)}</View>
      </TabSection>
    </>
  )
}

function ProviderRow({
  provider,
  connected,
  failing,
  open,
  onToggle,
  onSaved
}: {
  provider: Provider
  connected?: ConnectedProvider
  failing: boolean
  open: boolean
  onToggle: () => void
  onSaved: () => void
}) {
  const { colors } = useTheme()
  const [apiKey, setApiKey] = useState("")
  const [visible, setVisible] = useState(false)
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState<"save" | "remove" | null>(null)

  async function save() {
    setBusy("save")
    const next = await saveProviderKey(provider.id, { apiKey, baseUrl: "" })
    setBusy(null)
    setResult(next)
    if (!next.error) {
      setApiKey("")
      onSaved()
    }
  }

  async function remove() {
    setBusy("remove")
    const next = await removeProviderKey(provider.id)
    setBusy(null)
    setResult(next)
    if (!next.error) onSaved()
  }

  const tone = failing
    ? colors.destructive
    : connected
      ? colors.success
      : colors.mutedForeground

  return (
    <View style={[styles.provider, { backgroundColor: colors.sidebar }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.providerHead,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        <View style={[styles.logo, { backgroundColor: colors.background }]}>
          <Text style={{ fontFamily: sans(700), fontSize: 12 }}>
            {provider.name.charAt(0)}
          </Text>
        </View>
        <View style={styles.providerTexts}>
          <Text variant="label">{provider.name}</Text>
          <Text
            variant="xs"
            tone="muted"
            numberOfLines={1}
          >
            {provider.description}
          </Text>
        </View>
        <View style={[styles.pill, { backgroundColor: alpha(tone, 0.1) }]}>
          <Text
            variant="caption"
            style={{ color: tone }}
            numberOfLines={1}
          >
            {failing ? "No responde" : connectionLabel(connected)}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <Icon
            icon={ChevronDownIcon}
            color="mutedForeground"
          />
        </View>
      </Pressable>

      {open && (
        <View style={styles.providerBody}>
          <View style={[styles.keyBox, { backgroundColor: colors.background }]}>
            <TextInput
              accessibilityLabel={`Clave de ${provider.name}`}
              value={apiKey}
              onChangeText={setApiKey}
              secureTextEntry={!visible}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={
                connected
                  ? "Pega una clave nueva para reemplazarla"
                  : provider.keyPlaceholder
              }
              placeholderTextColor={colors.mutedForeground}
              style={[styles.keyInput, { color: colors.foreground }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={visible ? "Ocultar clave" : "Mostrar clave"}
              onPress={() => setVisible(!visible)}
              style={styles.eye}
            >
              <Icon
                icon={visible ? EyeOffIcon : EyeIcon}
                color="mutedForeground"
              />
            </Pressable>
          </View>

          {provider.keyUrl && (
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(provider.keyUrl!)}
              style={styles.keyLink}
            >
              <Text
                variant="xs"
                tone="muted"
                style={styles.underline}
              >
                Crear una clave en {provider.name}
              </Text>
              <Icon
                icon={ArrowUpRightIcon}
                size={12}
                color="mutedForeground"
              />
            </Pressable>
          )}

          <FormMessage result={result} />
          <Button
            style={styles.end}
            loading={busy === "save"}
            onPress={save}
          >
            {connected ? "Guardar cambios" : "Conectar"}
          </Button>
          {connected && (
            <Button
              variant="destructive"
              style={styles.start}
              loading={busy === "remove"}
              onPress={remove}
            >
              {`Desconectar ${provider.name}`}
            </Button>
          )}
        </View>
      )}
    </View>
  )
}

function connectionLabel(connected?: ConnectedProvider): string {
  if (!connected) return "Sin conectar"
  if (connected.keyHint) return `Conectado · …${connected.keyHint}`
  return "Conectado"
}

const styles = StyleSheet.create({
  end: { alignSelf: "flex-end" },
  start: { alignSelf: "flex-start" },
  segments: {
    flexDirection: "row",
    gap: 2,
    borderRadius: RADIUS.lg,
    padding: 2
  },
  segment: {
    flex: 1,
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADIUS.md
  },
  rows: { gap: 4 },
  provider: { borderRadius: RADIUS.xl },
  providerHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: 12
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  providerTexts: { flex: 1, minWidth: 0 },
  pill: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
    maxWidth: 140
  },
  providerBody: { gap: 12, paddingHorizontal: 12, paddingBottom: 12 },
  keyBox: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: RADIUS.lg
  },
  keyInput: {
    flex: 1,
    height: "100%",
    paddingHorizontal: 12,
    fontFamily: sans(400),
    fontSize: 14
  },
  eye: {
    width: 32,
    height: 32,
    marginRight: 4,
    alignItems: "center",
    justifyContent: "center"
  },
  keyLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  underline: { textDecorationLine: "underline" }
})
