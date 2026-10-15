import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  TextInput,
  View
} from "react-native"
import * as DocumentPicker from "expo-document-picker"
import { File } from "expo-file-system"
import { Image } from "expo-image"
import { type Href, router } from "expo-router"
import {
  ArchiveRestoreIcon,
  CheckIcon,
  DownloadIcon,
  FileTextIcon,
  Trash2Icon,
  UploadIcon,
  XIcon
} from "lucide-react-native"
import { ConfirmDialog } from "@/components/dialogs"
import { FormMessage } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import type { ArchivedChat } from "@/features/chat"
import { archiveChat, deleteChat } from "@/features/chat/api/chats"
import type { ModelInfo } from "@/libs/ai/models"
import { findProvider, parseModelId } from "@/libs/ai/providers"
import {
  ALL_SCOPE,
  type MonthSpend,
  PAID_PROVIDERS,
  type SpendScope,
  type SpendStatus,
  nextMonthLabel,
  scopeLabel
} from "@/libs/ai/spend"
import { formatCost, formatShortDate, formatTokens } from "@/libs/format"
import { saveFile } from "@/libs/save-file"
import { RADIUS, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import {
  type ModelUsage,
  type SentFile,
  type WorkUsage,
  deleteChats,
  exportChats,
  getArchivedChats,
  getSentFiles,
  getSpendLimits,
  getUsage,
  getWorkUsage,
  importChats,
  removeSpendLimit,
  saveSpendLimit
} from "../api/settings"
import {
  chatToMarkdown,
  importBatches,
  markdownFileName,
  parseChatExport
} from "../libs/chat-archive"
import { Stat, TabEmpty, TabLoading, TabSection } from "./tab-parts"

const WARN_PERCENT = Math.round(SITE.limits.spend.warnAt * 100)

/** Carga algo al montar; `null` mientras carga. */
function useLoad<T>(load: () => Promise<T>, key = "") {
  const [state, setState] = useState<{ key: string; data: T } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    load()
      .then((data) => {
        if (!cancelled) setState({ key, data })
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [load, key])

  const data = state?.key === key ? state.data : null
  return {
    data,
    failed,
    setData: (next: T) => setState({ key, data: next })
  }
}

/** Uso: primero el gasto del mes y sus límites; luego el uso de siempre y el de Work. */
export function UsageTab({ models }: { models: ModelInfo[] }) {
  const { data: usage, failed } = useLoad(getUsage)
  const { data: work } = useLoad(getWorkUsage)

  return (
    <>
      <SpendLimits />

      <TabSection
        title="Desde que empezaste"
        description="Todo lo que has usado, sumando todos los modelos."
      >
        {failed ? (
          <FormMessage
            result={{
              error: "No pudimos cargar tu uso. Cierra y vuelve a abrir."
            }}
          />
        ) : !usage ? (
          <TabLoading>Cargando tu uso…</TabLoading>
        ) : usage.length === 0 ? (
          <TabEmpty>
            Aún no hay uso. Aquí verás los tokens y el costo de cada modelo que
            uses.
          </TabEmpty>
        ) : (
          <Totals totals={sumUsage(usage)} />
        )}
      </TabSection>

      {work && (
        <TabSection
          title={`${SITE.brand.name} Work`}
          description="Lo que usó el agente de Work en el escritorio (también la voz y sus tareas), con los modelos de tu cuenta. Ya está sumado arriba."
        >
          {work.answers === 0 ? (
            <TabEmpty>
              Aún no hay uso de Work. Cuenta desde que se agregó esta sección;
              los modelos locales no pasan por tu cuenta.
            </TabEmpty>
          ) : (
            <Totals totals={work} />
          )}
        </TabSection>
      )}

      {usage && usage.length > 0 && (
        <TabSection
          title="Por modelo"
          description="Ordenados por tokens usados."
        >
          <UsageList
            usage={usage}
            models={models}
          />
        </TabSection>
      )}
    </>
  )
}

type Total = Pick<
  WorkUsage,
  "answers" | "inputTokens" | "outputTokens" | "cost"
>

/** Todos los modelos sumados. */
function sumUsage(usage: ModelUsage[]): Total {
  return usage.reduce<Total>(
    (sum, row) => ({
      answers: sum.answers + row.answers,
      inputTokens: sum.inputTokens + row.inputTokens,
      outputTokens: sum.outputTokens + row.outputTokens,
      cost: (sum.cost ?? 0) + (row.cost ?? 0)
    }),
    { answers: 0, inputTokens: 0, outputTokens: 0, cost: 0 }
  )
}

function Totals({ totals }: { totals: Total }) {
  return (
    <View style={styles.stats}>
      <Stat
        label="Respuestas"
        value={String(totals.answers)}
      />
      <Stat
        label="Tokens de entrada"
        value={formatTokens(totals.inputTokens)}
      />
      <Stat
        label="Tokens de salida"
        value={formatTokens(totals.outputTokens)}
      />
      <Stat
        label="Costo"
        value={formatCost(totals.cost ?? 0)}
      />
    </View>
  )
}

function UsageList({
  usage,
  models
}: {
  usage: ModelUsage[]
  models: ModelInfo[]
}) {
  const { colors } = useTheme()
  const maxTokens = Math.max(
    ...usage.map((row) => row.inputTokens + row.outputTokens)
  )

  return (
    <View style={styles.rows}>
      {usage.map((row) => {
        const { source, modelId } = parseModelId(row.model)
        const name =
          models.find((item) => item.id === row.model)?.name ?? modelId
        const tokens = row.inputTokens + row.outputTokens
        const brand =
          source === "openrouter"
            ? modelId.split("/")[0]
            : (findProvider(source)?.name ?? source)

        return (
          <View
            key={row.model}
            style={[styles.usageRow, { backgroundColor: colors.sidebar }]}
          >
            <View style={styles.usageHead}>
              <View
                style={[styles.logo, { backgroundColor: colors.background }]}
              >
                <Text style={{ fontFamily: sans(700), fontSize: 12 }}>
                  {brand.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text
                  variant="label"
                  numberOfLines={1}
                >
                  {name}
                </Text>
                <Text
                  variant="xs"
                  tone="muted"
                >
                  {row.answers} respuestas · {formatTokens(row.inputTokens)}{" "}
                  entrada · {formatTokens(row.outputTokens)} salida
                </Text>
              </View>
              <Text style={styles.cost}>
                {row.cost === null ? "Sin precio" : formatCost(row.cost)}
              </Text>
            </View>
            <View style={[styles.bar, { backgroundColor: colors.muted }]}>
              <View
                style={[
                  styles.fill,
                  {
                    backgroundColor: colors.foreground,
                    width: `${(tokens / maxTokens) * 100}%`
                  }
                ]}
              />
            </View>
          </View>
        )
      })}
    </View>
  )
}

/**
 * El gasto de este mes y sus límites, en total o por proveedor. Al 80% el
 * chat avisa; al 100% solo responden los modelos gratis.
 */
function SpendLimits() {
  const { colors } = useTheme()
  const [version, setVersion] = useState(0)
  const { data, failed } = useLoad<MonthSpend>(getSpendLimits, String(version))
  const [scope, setScope] = useState<SpendScope>(ALL_SCOPE)
  const [amount, setAmount] = useState("")
  const [result, setResult] = useState<ActionResult>({})
  const [removeResult, setRemoveResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const next = await saveSpendLimit(scope, amount)
    setBusy(false)
    setResult(next)
    if (!next.error) {
      setAmount("")
      setVersion((value) => value + 1)
    }
  }

  async function remove(target: SpendScope) {
    setBusy(true)
    const next = await removeSpendLimit(target)
    setBusy(false)
    setRemoveResult(next)
    if (!next.error) setVersion((value) => value + 1)
  }

  const reset = nextMonthLabel()
  const monthly = data?.statuses.find((item) => item.scope === ALL_SCOPE)
  const byProvider =
    data?.statuses.filter((item) => item.scope !== ALL_SCOPE) ?? []

  return (
    <TabSection
      title="Gasto de este mes"
      description={`Lo que gastas con tus claves; los modelos gratis no cuentan. Se reinicia el ${reset}.`}
    >
      {failed && (
        <FormMessage
          result={{ error: "No pudimos cargar tu gasto. Intenta de nuevo." }}
        />
      )}
      {!data && !failed && <TabLoading>Cargando tu gasto…</TabLoading>}

      {data && (
        <View style={[styles.spend, { backgroundColor: colors.sidebar }]}>
          <View style={styles.spendHead}>
            <View>
              <Text
                variant="xs"
                tone="muted"
              >
                Llevas
              </Text>
              <Text style={styles.spent}>
                {formatCost(data.spent[ALL_SCOPE] ?? 0)}
              </Text>
            </View>
            {monthly && (
              <View style={styles.limitRow}>
                <Text
                  variant="small"
                  tone="muted"
                >
                  de {formatCost(monthly.amount)} al mes
                </Text>
                <RemoveButton
                  label="Quitar el límite mensual"
                  disabled={busy}
                  onPress={() => remove(ALL_SCOPE)}
                />
              </View>
            )}
          </View>

          {monthly ? (
            <>
              <SpendBar status={monthly} />
              <Text
                variant="xs"
                tone="muted"
              >
                {limitHint(monthly, reset)}
              </Text>
            </>
          ) : (
            <Text
              variant="xs"
              tone="muted"
            >
              Sin límite mensual. Ponle uno abajo y te avisamos al{" "}
              {WARN_PERCENT}% antes de gastar de más.
            </Text>
          )}

          {byProvider.map((status) => {
            const name = findProvider(status.scope)?.name ?? status.scope
            return (
              <View
                key={status.scope}
                style={styles.providerLimit}
              >
                <View style={styles.limitRow}>
                  <Text
                    variant="label"
                    numberOfLines={1}
                    style={styles.flex}
                  >
                    {name}
                  </Text>
                  <Text
                    variant="small"
                    tone="muted"
                  >
                    {formatCost(status.spent)} de {formatCost(status.amount)}
                  </Text>
                  <RemoveButton
                    label={`Quitar el límite de ${name}`}
                    disabled={busy}
                    onPress={() => remove(status.scope)}
                  />
                </View>
                <SpendBar status={status} />
              </View>
            )
          })}
        </View>
      )}
      <FormMessage result={removeResult} />

      <View style={styles.newLimit}>
        <View>
          <Text variant="label">Poner un límite</Text>
          <Text
            variant="xs"
            tone="muted"
          >
            Al {WARN_PERCENT}% te avisamos en el chat; al 100% se pausan los
            modelos de pago de ese límite. Si ya tiene uno, se reemplaza.
          </Text>
        </View>
        <View style={styles.limitForm}>
          <Menu
            width={240}
            entries={[
              {
                label: "Todo lo del mes",
                icon: scope === ALL_SCOPE ? CheckIcon : undefined,
                onSelect: () => setScope(ALL_SCOPE)
              },
              { heading: "Solo un proveedor" },
              ...PAID_PROVIDERS.map((provider) => ({
                label: provider.name,
                icon: scope === provider.id ? CheckIcon : undefined,
                onSelect: () => setScope(provider.id)
              }))
            ]}
            trigger={({ onPress }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Aplica a"
                onPress={onPress}
                style={[styles.input, { backgroundColor: colors.sidebar }]}
              >
                <Text
                  variant="small"
                  numberOfLines={1}
                >
                  {scope === ALL_SCOPE ? "Todo lo del mes" : scopeLabel(scope)}
                </Text>
              </Pressable>
            )}
          />
          <View
            style={[
              styles.input,
              styles.amount,
              { backgroundColor: colors.sidebar }
            ]}
          >
            <Text tone="muted">$</Text>
            <TextInput
              accessibilityLabel="Monto en dólares"
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="10.00"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.amountInput, { color: colors.foreground }]}
            />
          </View>
          <Button
            loading={busy}
            onPress={save}
            style={styles.save}
          >
            Guardar
          </Button>
        </View>
        <FormMessage result={result} />
      </View>
    </TabSection>
  )
}

/** Tinta mientras va bien; ámbar desde el aviso; rojo al llegar al límite. */
function SpendBar({ status }: { status: SpendStatus }) {
  const { colors } = useTheme()
  const tone =
    status.percent >= 1
      ? colors.destructive
      : status.percent >= SITE.limits.spend.warnAt
        ? colors.warning
        : colors.foreground

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.min(Math.round(status.percent * 100), 100)
      }}
      style={[styles.bar, { backgroundColor: colors.muted }]}
    >
      <View
        style={[
          styles.fill,
          {
            backgroundColor: tone,
            width: `${Math.min(status.percent, 1) * 100}%`
          }
        ]}
      />
    </View>
  )
}

function RemoveButton({
  label,
  disabled,
  onPress
}: {
  label: string
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={styles.remove}
    >
      <Icon
        icon={XIcon}
        size={14}
        color="mutedForeground"
      />
    </Pressable>
  )
}

function limitHint(status: SpendStatus, reset: string): string {
  const percent = Math.floor(status.percent * 100)
  if (status.percent >= 1) {
    return `Llegaste al límite: los modelos de pago están en pausa hasta el ${reset}.`
  }
  if (status.percent >= SITE.limits.spend.warnAt) {
    return `Vas en ${percent}%: te queda ${formatCost(status.amount - status.spent)}.`
  }
  return `Vas en ${percent}%. Te avisamos al llegar a ${formatCost(status.amount * SITE.limits.spend.warnAt)}.`
}

/** Control de datos: exportar e importar, archivadas, archivos enviados y borrar todo. */
export function DataTab({ onChatsChanged }: { onChatsChanged: () => void }) {
  const { colors } = useTheme()
  const { data: files, failed, setData: setFiles } = useLoad(getSentFiles)
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<ActionResult>({})

  async function removeAll() {
    const response = await deleteChats()
    setResult(response)
    if (response.error) return response.error
    setFiles([])
    onChatsChanged()
    router.replace(SITE.routes.chat as Href)
  }

  const images = (files ?? []).filter((file) =>
    file.mediaType.startsWith("image/")
  )
  const documents = (files ?? []).filter(
    (file) => !file.mediaType.startsWith("image/")
  )

  return (
    <>
      <TabSection
        title="Exportar e importar"
        description="Descarga tus conversaciones (solo el texto) o trae las que tienes en ChatGPT o Claude: sube su conversations.json o el .zip de la exportación."
      >
        <ChatTransfer onImported={onChatsChanged} />
      </TabSection>

      <TabSection
        title="Conversaciones archivadas"
        description="No aparecen en el sidebar, pero siguen en el buscador."
      >
        <ArchivedChats onChanged={onChatsChanged} />
      </TabSection>

      <TabSection
        title="Imágenes enviadas"
        description="Se guardan en privado; solo tú puedes verlas."
      >
        {failed && (
          <FormMessage
            result={{
              error: "No pudimos cargar tus archivos. Cierra y vuelve a abrir."
            }}
          />
        )}
        {files === null ? (
          !failed && <TabLoading />
        ) : images.length === 0 ? (
          <TabEmpty>Aún no has enviado imágenes.</TabEmpty>
        ) : (
          <View style={styles.images}>
            {images.map((file, index) => (
              <Pressable
                key={`${file.url}-${index}`}
                accessibilityRole="link"
                accessibilityLabel={`${file.filename} · ${file.chatTitle}`}
                onPress={() => Linking.openURL(file.url)}
                style={[styles.imageCell, { backgroundColor: colors.sidebar }]}
              >
                <Image
                  source={{ uri: file.url }}
                  style={styles.image}
                  contentFit="cover"
                />
              </Pressable>
            ))}
          </View>
        )}
      </TabSection>

      <TabSection title="Documentos enviados">
        {files === null ? (
          !failed && <TabLoading />
        ) : documents.length === 0 ? (
          <TabEmpty>Aún no has enviado documentos.</TabEmpty>
        ) : (
          <View style={styles.rows}>
            {documents.map((file, index) => (
              <SentDocument
                key={`${file.url}-${index}`}
                file={file}
              />
            ))}
          </View>
        )}
      </TabSection>

      <TabSection
        title="Borrar todas las conversaciones"
        description="Se borran todos tus chats, sus mensajes y sus archivos. Tu configuración y tu historial de uso se conservan."
      >
        <Button
          variant="destructive"
          size="lg"
          onPress={() => setConfirming(true)}
          style={styles.start}
        >
          Borrar todas las conversaciones
        </Button>
        <FormMessage result={result} />
      </TabSection>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="¿Borrar todas las conversaciones?"
        confirmLabel="Sí, borrar todo"
        onConfirm={removeAll}
      >
        ¿Seguro? Esto no se puede deshacer.
      </ConfirmDialog>
    </>
  )
}

function SentDocument({ file }: { file: SentFile }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.document, { backgroundColor: colors.sidebar }]}>
      <Icon
        icon={FileTextIcon}
        color="mutedForeground"
      />
      <Text
        variant="label"
        numberOfLines={1}
        style={[styles.flex, styles.underline]}
        onPress={() => Linking.openURL(file.url)}
      >
        {file.filename}
      </Text>
      <Text
        variant="xs"
        tone="muted"
        numberOfLines={1}
        style={styles.chatTitle}
        onPress={() =>
          router.push(`${SITE.routes.chat}/${file.chatId}` as Href)
        }
      >
        {file.chatTitle}
      </Text>
    </View>
  )
}

/** Las archivadas: abrirlas, devolverlas al sidebar o borrarlas. */
function ArchivedChats({ onChanged }: { onChanged: () => void }) {
  const { colors } = useTheme()
  const { data: chats, failed, setData } = useLoad(getArchivedChats)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState("")
  const [deleting, setDeleting] = useState<ArchivedChat>()

  async function run(id: string, action: () => Promise<{ error?: string }>) {
    setBusyId(id)
    const result = await action()
    setBusyId(null)
    setError(result.error ?? "")
    if (!result.error) {
      setData((chats ?? []).filter((chat) => chat.id !== id))
      onChanged()
    }
  }

  if (failed) {
    return (
      <FormMessage
        result={{
          error: "No pudimos cargar las archivadas. Cierra y vuelve a abrir."
        }}
      />
    )
  }
  if (chats === null) return <TabLoading />
  if (chats.length === 0) {
    return (
      <TabEmpty>
        No tienes conversaciones archivadas. Archiva una desde su menú “⋯”.
      </TabEmpty>
    )
  }

  return (
    <>
      <View style={[styles.archived, { backgroundColor: colors.sidebar }]}>
        {chats.map((chat) => (
          <View
            key={chat.id}
            style={styles.archivedRow}
          >
            <Text
              variant="small"
              numberOfLines={1}
              style={styles.flex}
              onPress={() =>
                router.push(`${SITE.routes.chat}/${chat.id}` as Href)
              }
            >
              {chat.title}
            </Text>
            <Text
              variant="xs"
              tone="muted"
            >
              {formatShortDate(chat.archivedAt)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Desarchivar “${chat.title}”`}
              disabled={busyId === chat.id}
              onPress={() => run(chat.id, () => archiveChat(chat.id, false))}
              style={styles.remove}
            >
              <Icon
                icon={ArchiveRestoreIcon}
                color="mutedForeground"
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Eliminar “${chat.title}”`}
              disabled={busyId === chat.id}
              onPress={() => setDeleting(chat)}
              style={styles.remove}
            >
              <Icon
                icon={Trash2Icon}
                color="mutedForeground"
              />
            </Pressable>
          </View>
        ))}
      </View>
      <FormMessage result={{ error }} />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(undefined)}
        title="¿Eliminar conversación?"
        confirmLabel="Eliminar"
        onConfirm={async () => {
          if (deleting) await run(deleting.id, () => deleteChat(deleting.id))
        }}
      >
        “{deleting?.title}” y sus archivos se borrarán para siempre.
      </ConfirmDialog>
    </>
  )
}

/**
 * Descargar tus conversaciones (JSON o Markdown) y traer las de ChatGPT o
 * Claude (su `conversations.json`, o el .zip tal como lo descargas).
 */
function ChatTransfer({ onImported }: { onImported: () => void }) {
  const [busy, setBusy] = useState<"json" | "markdown" | "import" | null>(null)
  const [progress, setProgress] = useState("")
  const [result, setResult] = useState<ActionResult>({})

  async function download(format: "json" | "markdown") {
    setBusy(format)
    setResult({})
    try {
      const chats = await exportChats()
      const date = new Date().toISOString().slice(0, 10)
      const base = `${SITE.brand.name.toLowerCase()}-conversaciones-${date}`
      if (chats.length === 0) {
        setResult({ info: "Aún no tienes conversaciones para exportar." })
      } else if (format === "json") {
        const json = JSON.stringify({ exportedAt: new Date(), chats }, null, 2)
        await saveFile(json, `${base}.json`, "application/json")
      } else {
        const { default: JSZip } = await import("jszip")
        const zip = new JSZip()
        chats.forEach((chat, index) =>
          zip.file(markdownFileName(chat, index), chatToMarkdown(chat))
        )
        const bytes = await zip.generateAsync({ type: "uint8array" })
        await saveFile(bytes, `${base}.zip`, "application/zip")
      }
    } catch {
      setResult({ error: "No pudimos exportar. Intenta de nuevo." })
    }
    setBusy(null)
  }

  async function upload() {
    const picked = await DocumentPicker.getDocumentAsync({
      type: ["application/json", "application/zip", "*/*"],
      copyToCacheDirectory: true
    })
    if (picked.canceled) return
    const asset = picked.assets[0]

    setBusy("import")
    setResult({})
    try {
      const parsed = parseChatExport(JSON.parse(await readExport(asset)))
      if (!parsed || parsed.chats.length === 0) {
        setResult({
          error:
            "Ese archivo no es una exportación de ChatGPT o Claude (busca conversations.json)."
        })
      } else {
        const batches = importBatches(parsed.chats)
        let imported = 0
        let failedCount = 0
        for (const batch of batches) {
          setProgress(
            `Importando ${imported + failedCount} de ${parsed.chats.length}…`
          )
          const response = await importChats(batch)
          if (response.error) failedCount += batch.length
          else imported += response.imported ?? 0
        }
        setResult(
          failedCount > 0
            ? {
                warning: `Se importaron ${imported} de ${parsed.chats.length} conversaciones de ${parsed.source}. ${failedCount} no se pudieron guardar.`
              }
            : {
                message: `Listo: ${imported} conversaciones de ${parsed.source}. Ya están en tu sidebar.`
              }
        )
        if (imported > 0) onImported()
      }
    } catch {
      setResult({ error: "No pudimos leer el archivo." })
    }
    setProgress("")
    setBusy(null)
  }

  return (
    <View style={styles.transfer}>
      <View style={styles.transferButtons}>
        <TransferButton
          busy={busy === "json"}
          disabled={busy !== null}
          icon={DownloadIcon}
          onPress={() => download("json")}
        >
          Exportar JSON
        </TransferButton>
        <TransferButton
          busy={busy === "markdown"}
          disabled={busy !== null}
          icon={DownloadIcon}
          onPress={() => download("markdown")}
        >
          Exportar Markdown (.zip)
        </TransferButton>
        <TransferButton
          busy={busy === "import"}
          disabled={busy !== null}
          icon={UploadIcon}
          onPress={upload}
        >
          {progress || "Importar de ChatGPT o Claude"}
        </TransferButton>
      </View>
      <FormMessage result={result} />
    </View>
  )
}

function TransferButton({
  busy,
  disabled,
  icon,
  onPress,
  children
}: {
  busy: boolean
  disabled: boolean
  icon: typeof DownloadIcon
  onPress: () => void
  children: string
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.transferButton,
        {
          backgroundColor: pressed ? colors.muted : colors.sidebar,
          opacity: disabled && !busy ? 0.6 : 1
        }
      ]}
    >
      {busy ? (
        <ActivityIndicator
          size="small"
          color={colors.foreground}
        />
      ) : (
        <Icon icon={icon} />
      )}
      <Text variant="label">{children}</Text>
    </Pressable>
  )
}

// El texto de `conversations.json`, suelto o dentro del .zip de la exportación.
async function readExport(
  asset: DocumentPicker.DocumentPickerAsset
): Promise<string> {
  const isZip = asset.name.toLowerCase().endsWith(".zip")
  const bytes = asset.file
    ? new Uint8Array(await asset.file.arrayBuffer())
    : await new File(asset.uri).bytes()
  if (!isZip) return new TextDecoder().decode(bytes)

  const { default: JSZip } = await import("jszip")
  const zip = await JSZip.loadAsync(bytes)
  const entry = Object.values(zip.files).find((item) =>
    item.name.toLowerCase().endsWith("conversations.json")
  )
  if (!entry) throw new Error("Sin conversations.json")
  return entry.async("string")
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: "flex-start" },
  underline: { textDecorationLine: "underline" },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rows: { gap: 4 },
  usageRow: { borderRadius: RADIUS.xl, padding: 12, gap: 12 },
  usageHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  cost: { fontFamily: sans(600), fontSize: 14 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  spend: { gap: 16, borderRadius: RADIUS.xl, padding: 16 },
  spendHead: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12
  },
  spent: { fontFamily: sans(600), fontSize: 24, lineHeight: 30 },
  limitRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  providerLimit: { gap: 8 },
  remove: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  newLimit: { gap: 12 },
  limitForm: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    height: 40,
    minWidth: 160,
    justifyContent: "center",
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  amount: { minWidth: 120, flexDirection: "row", alignItems: "center", gap: 4 },
  amountInput: { flex: 1, height: "100%", fontFamily: sans(400), fontSize: 14 },
  save: { height: 40 },
  images: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  imageCell: {
    width: 88,
    height: 88,
    borderRadius: RADIUS.xl,
    overflow: "hidden"
  },
  image: { width: "100%", height: "100%" },
  document: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: 12
  },
  chatTitle: { maxWidth: 160 },
  archived: { gap: 2, borderRadius: RADIUS.xl, padding: 6 },
  archivedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 10
  },
  transfer: { gap: 12 },
  transferButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  transferButton: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16
  }
})
