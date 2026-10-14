import { useCallback, useEffect, useState } from "react"
import { Linking, StyleSheet, View } from "react-native"
import { type Href, router } from "expo-router"
import { Field, FormMessage } from "@/components/form"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { TabSection } from "@/features/user/components/tab-parts"
import { RADIUS, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import {
  getRemoteStatus,
  getRemoteTelegram,
  pairRemoteTelegram,
  setRemoteModel,
  unlinkRemoteTelegram
} from "../api/remote"
import { QrCode } from "../components/qr-code"
import {
  CAN_STORE_REMOTE,
  readRemote,
  removeRemote,
  saveRemote
} from "../libs/remote-instance"
import { REMOTE_ROUTE } from "../routes"
import type {
  RemoteCredential,
  RemoteStatus,
  TelegramPairing,
  TelegramStatus
} from "../types"

/**
 * Configuración → Instancia remota: tu servidor de May-O (`mayo serve`).
 * Agregarlo (token en el llavero del teléfono), probarlo, elegir el modelo de
 * allá, abrir sus conversaciones y unir Telegram.
 */
export function RemoteSettings({ onNavigate }: { onNavigate?: () => void }) {
  const [saved, setSaved] = useState<RemoteCredential | null>()
  const [status, setStatus] = useState<RemoteStatus | null>(null)
  const [editing, setEditing] = useState(false)

  const test = useCallback(async () => {
    setStatus(null)
    setStatus(await getRemoteStatus())
  }, [])

  useEffect(() => {
    let active = true
    void readRemote().then((remote) => {
      if (!active) return
      setSaved(remote)
      if (remote) void test()
    })
    return () => {
      active = false
    }
  }, [test])

  if (!CAN_STORE_REMOTE) {
    return (
      <TabSection
        title="Tu servidor"
        description="Disponible en la app de iOS y Android: ahí el token se guarda cifrado."
      >
        {null}
      </TabSection>
    )
  }
  if (saved === undefined) return null

  return (
    <>
      <TabSection
        title="Tu servidor"
        description="May-O en tu propio servidor (mayo serve): su agente trabaja allá, con sus archivos y sus claves. El token se guarda cifrado solo en este teléfono."
      >
        {!saved || editing ? (
          <InstanceForm
            saved={saved}
            onSaved={async () => {
              setEditing(false)
              setSaved(await readRemote())
              await test()
            }}
            onCancel={saved ? () => setEditing(false) : undefined}
          />
        ) : (
          <InstanceCard
            saved={saved}
            status={status}
            onTest={() => void test()}
            onEdit={() => setEditing(true)}
            onRemove={async () => {
              await removeRemote()
              setSaved(null)
              setStatus(null)
            }}
            onOpen={() => {
              onNavigate?.()
              router.navigate(REMOTE_ROUTE as Href)
            }}
          />
        )}
      </TabSection>

      {status?.ok && (
        <>
          <TabSection
            title="Modelo en tu servidor"
            description="El agente de allá usa sus propias claves o modelos locales. Escríbelo como proveedor:modelo."
          >
            <ModelForm current={status.me.settings.model ?? ""} />
          </TabSection>
          <TabSection
            title="Telegram"
            description="Habla con tu agente desde Telegram: abre el bot con tu código (o escanea el QR desde otro teléfono)."
          >
            <TelegramConnect />
          </TabSection>
        </>
      )}
    </>
  )
}

function InstanceCard({
  saved,
  status,
  onTest,
  onEdit,
  onRemove,
  onOpen
}: {
  saved: RemoteCredential
  status: RemoteStatus | null
  onTest: () => void
  onEdit: () => void
  onRemove: () => void
  onOpen: () => void
}) {
  const { colors } = useTheme()

  return (
    <View style={[styles.card, { backgroundColor: colors.sidebar }]}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text variant="label">{saved.name}</Text>
          <Text
            variant="xs"
            tone="muted"
            numberOfLines={1}
          >
            {saved.url} · token …{saved.token.slice(-4)}
          </Text>
        </View>
        <StatusPill
          tone={!status ? "neutral" : status.ok ? "success" : "danger"}
        >
          {!status
            ? "Probando…"
            : status.ok
              ? `Conectado · v${status.version}`
              : "Sin conexión"}
        </StatusPill>
      </View>
      {status && (
        <Text
          variant="xs"
          tone={status.ok ? "muted" : "destructive"}
        >
          {status.ok
            ? `Entraste como ${status.me.name}${status.me.role === "admin" ? " (dueña del servidor)" : ""}.`
            : status.error}
        </Text>
      )}
      <View style={styles.actions}>
        <Button
          variant="ghost"
          size="sm"
          onPress={onRemove}
          label="Quitar"
        />
        <Button
          variant="ghost"
          size="sm"
          onPress={onEdit}
          label="Editar"
        />
        <Button
          variant="outline"
          size="sm"
          onPress={onTest}
          label="Probar conexión"
        />
        {status?.ok && (
          <Button
            size="sm"
            onPress={onOpen}
            label="Hablar con tu agente"
          />
        )}
      </View>
    </View>
  )
}

function InstanceForm({
  saved,
  onSaved,
  onCancel
}: {
  saved: RemoteCredential | null
  onSaved: () => Promise<void>
  onCancel?: () => void
}) {
  const [url, setUrl] = useState(saved?.url ?? "")
  const [token, setToken] = useState("")
  const [name, setName] = useState(saved?.name ?? "")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ActionResult>({})

  async function submit() {
    setBusy(true)
    const next = await saveRemote({ url, token, name })
    setResult(next)
    if (!next.error) await onSaved()
    setBusy(false)
  }

  return (
    <View style={styles.form}>
      <Field
        label="Dirección del servidor"
        value={url}
        onChangeText={setUrl}
        placeholder="https://mayo.tudominio.com"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
      />
      <Field
        label="Token"
        value={token}
        onChangeText={setToken}
        placeholder={saved ? "Pega un token nuevo para reemplazarlo" : "mayo_…"}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry
      />
      <Field
        label="Nombre (opcional)"
        value={name}
        onChangeText={setName}
        placeholder="Mi VPS"
        maxLength={60}
      />
      <FormMessage result={result} />
      <View style={styles.actions}>
        {onCancel && (
          <Button
            variant="ghost"
            onPress={onCancel}
            label="Cancelar"
          />
        )}
        <Button
          loading={busy}
          onPress={() => void submit()}
          label="Guardar y probar"
        />
      </View>
    </View>
  )
}

function ModelForm({ current }: { current: string }) {
  const [model, setModel] = useState(current)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<ActionResult>(
    current ? {} : { warning: "Tu servidor aún no tiene modelo: elige uno." }
  )

  async function submit() {
    setSaving(true)
    const next = await setRemoteModel(model)
    setSaving(false)
    setResult(next.error ? next : { message: "Guardado en tu servidor." })
  }

  return (
    <View style={styles.form}>
      <Field
        label="Modelo"
        value={model}
        onChangeText={setModel}
        placeholder="openrouter:openrouter/free"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <FormMessage result={result} />
      <View style={styles.actions}>
        <Button
          loading={saving}
          disabled={!model.trim()}
          onPress={() => void submit()}
          label="Guardar"
        />
      </View>
    </View>
  )
}

/** «Conectar Telegram»: código, botón para abrir el bot y el QR del enlace. */
function TelegramConnect() {
  const { colors } = useTheme()
  const [status, setStatus] = useState<TelegramStatus | null>()
  const [pairing, setPairing] = useState<TelegramPairing | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ActionResult>({})

  useEffect(() => {
    let active = true
    void getRemoteTelegram().then((next) => active && setStatus(next))
    return () => {
      active = false
    }
  }, [])

  async function pair() {
    setBusy(true)
    const next = await pairRemoteTelegram()
    setBusy(false)
    if ("error" in next) return setResult(next)
    setResult({})
    setPairing(next.pairing)
  }

  async function unlink() {
    setBusy(true)
    const next = await unlinkRemoteTelegram()
    setBusy(false)
    setResult(next)
    setStatus(await getRemoteTelegram())
  }

  if (status === undefined) return null
  const linked = status?.linked ?? []

  return (
    <View style={[styles.card, { backgroundColor: colors.sidebar }]}>
      <View style={styles.row}>
        <Text
          variant="small"
          style={styles.grow}
        >
          {status?.bot
            ? `Bot del servidor: ${status.bot}`
            : "Tu servidor aún no tiene bot (mayo gateway token)."}
        </Text>
        <StatusPill tone={linked.length > 0 ? "success" : "neutral"}>
          {linked.length > 0 ? `${linked.length} unido(s)` : "Sin unir"}
        </StatusPill>
      </View>

      {pairing && (
        <View style={[styles.pairing, { backgroundColor: colors.background }]}>
          {pairing.link && (
            <>
              <QrCode
                value={pairing.link}
                label="QR para abrir el bot de Telegram con tu código"
              />
              <Button
                onPress={() => void Linking.openURL(pairing.link!)}
                label="Abrir Telegram"
              />
            </>
          )}
          <Text
            variant="small"
            tone="muted"
            style={styles.center}
          >
            {pairing.link
              ? `Código ${pairing.code}`
              : `Escríbele /start ${pairing.code} al bot cuando esté listo.`}
          </Text>
        </View>
      )}

      <FormMessage result={result} />
      <View style={styles.actions}>
        {linked.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onPress={() => void unlink()}
            label="Desunir"
          />
        )}
        <Button
          size="sm"
          loading={busy}
          onPress={() => void pair()}
          label={pairing ? "Otro código" : "Conectar Telegram"}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: { gap: 12, borderRadius: RADIUS.xl, padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8
  },
  form: { gap: 12 },
  pairing: {
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    padding: 16
  },
  center: { textAlign: "center" }
})
