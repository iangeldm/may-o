import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router } from "expo-router"
import {
  BookOpenIcon,
  ChevronDownIcon,
  ClockIcon,
  ExternalLinkIcon,
  GlobeIcon,
  KeyRoundIcon,
  LockIcon,
  type LucideIcon,
  PencilIcon,
  PlugIcon,
  SendIcon,
  ShieldQuestionIcon,
  Trash2Icon,
  XCircleIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { stringify } from "yaml"
import { ConfirmDialog, DialogButton } from "@/components/dialogs"
import { FormMessage } from "@/components/form"
import { Markdown } from "@/components/markdown"
import { PageBar } from "@/components/page-bar"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { usesKey } from "@/libs/mcp/types"
import { FONTS, LAYOUT, RADIUS, TYPE, alpha, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import {
  deletePlugin,
  getPlugin,
  getReviewQueue,
  installPlugin,
  reviewPlugin,
  submitPlugin,
  uninstallPlugin
} from "../api/extensions"
import {
  InstallsLabel,
  PluginIcon,
  StatusBadge,
  contentsLabel
} from "../components/cards"
import { categoryLabel } from "../libs/catalog"
import type { Manifest } from "../libs/manifest"
import type { PluginDetail, PluginStatus } from "../types"

/*
 * Una extensión (web: plugin-page, plugin-header, plugin-contents,
 * install-dialog, author-panel) y la revisión de los admins (review,
 * review-card).
 */

/** El marco común: barra con "Extensiones" arriba y la columna de 896px. */
function Page({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}) {
  const shell = useShell()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const wide = width >= LAYOUT.md

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title={title}
        parent={{ href: SITE.routes.extensions, label: "Extensiones" }}
        onOpenSidebar={shell.openSidebar}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: wide ? 24 : 16, paddingTop: wide ? 32 : 16 }
        ]}
      >
        {children}
      </ScrollView>
    </View>
  )
}

/** /extensions/<slug>: qué trae, instalarla y, si es tuya, administrarla. */
export function PluginScreen({ slug }: { slug: string }) {
  const { colors } = useTheme()
  const [plugin, setPlugin] = useState<PluginDetail | null | undefined>()
  const [version, setVersion] = useState(0)
  const [view, setView] = useState<"contents" | "source">("contents")

  useEffect(() => {
    let cancelled = false
    getPlugin(slug)
      .then((next) => {
        if (!cancelled) setPlugin(next)
      })
      .catch(() => {
        if (!cancelled) setPlugin(null)
      })
    return () => {
      cancelled = true
    }
  }, [slug, version])

  const reload = () => setVersion((value) => value + 1)

  if (plugin === undefined) {
    return (
      <Page title="Extensión">
        <ActivityIndicator color={colors.mutedForeground} />
      </Page>
    )
  }
  if (plugin === null) {
    return (
      <Page title="Extensión">
        <Text variant="dialogTitle">No encontramos esta extensión.</Text>
      </Page>
    )
  }

  return (
    <Page title={plugin.name}>
      <PluginHeader
        plugin={plugin}
        onChanged={reload}
      />
      {plugin.mine && (
        <AuthorPanel
          plugin={plugin}
          onChanged={reload}
        />
      )}

      <Segments
        value={view}
        options={[
          { value: "contents", label: "Contenido" },
          { value: "source", label: "Código" }
        ]}
        onChange={setView}
      />

      <View style={[styles.shelf, { backgroundColor: colors.sidebar }]}>
        {view === "contents" ? (
          <PluginContents manifest={plugin.manifest} />
        ) : (
          <View style={[styles.source, { backgroundColor: colors.background }]}>
            <Markdown
              text={`\`\`\`yaml\n${stringify(plugin.manifest, { lineWidth: 0 })}\`\`\``}
            />
          </View>
        )}
      </View>
    </Page>
  )
}

/** Botones segmentados (web: editor/inputs.tsx `Segmented`). */
export function Segments<T extends string>({
  value,
  options,
  onChange
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  const { colors } = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.segments, { backgroundColor: colors.sidebar }]}
    >
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === option.value }}
          onPress={() => onChange(option.value)}
          style={[
            styles.segment,
            value === option.value && { backgroundColor: colors.background }
          ]}
        >
          <Text
            variant="caption"
            tone={value === option.value ? "default" : "muted"}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}

function PluginHeader({
  plugin,
  onChanged
}: {
  plugin: PluginDetail
  onChanged: () => void
}) {
  const { width } = useWindowDimensions()
  const [installing, setInstalling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const outdated =
    plugin.installed && plugin.installedVersion !== plugin.version
  const canInstall = plugin.status === "published" || plugin.mine

  async function uninstall() {
    setBusy(true)
    const result = await uninstallPlugin(plugin.id)
    setBusy(false)
    setError(result.error ?? "")
    if (!result.error) onChanged()
  }

  return (
    <View style={[styles.header, width >= 640 && styles.headerWide]}>
      <PluginIcon
        name={plugin.icon}
        size="lg"
      />
      <View style={styles.flex}>
        <View style={styles.titleRow}>
          <Text style={TYPE.display}>{plugin.name}</Text>
          <StatusBadge plugin={plugin} />
        </View>
        <View style={styles.metaRow}>
          <Text
            variant="small"
            tone="muted"
          >
            {plugin.authorName} · {categoryLabel(plugin.category)} · v
            {plugin.version} ·
          </Text>
          <InstallsLabel count={plugin.installs} />
        </View>
        <Text style={styles.description}>{plugin.description}</Text>
        {error ? (
          <Text
            variant="small"
            tone="destructive"
          >
            {error}
          </Text>
        ) : null}
      </View>
      <View style={styles.headerActions}>
        {plugin.installed && (
          <Button
            variant="secondary"
            size="lg"
            loading={busy}
            onPress={uninstall}
          >
            {plugin.mine ? "Desactivar" : "Desinstalar"}
          </Button>
        )}
        {canInstall && (!plugin.installed || outdated) && (
          <Button
            size="lg"
            onPress={() => setInstalling(true)}
          >
            {outdated
              ? `Actualizar a v${plugin.version}`
              : plugin.mine
                ? "Activar"
                : "Instalar"}
          </Button>
        )}
      </View>

      {installing && (
        <InstallDialog
          plugin={plugin}
          onClose={() => setInstalling(false)}
          onInstalled={() => {
            setInstalling(false)
            onChanged()
          }}
        />
      )}
    </View>
  )
}

/** Dice qué se agrega y pide la clave de cada servidor que la necesita. */
function InstallDialog({
  plugin,
  onClose,
  onInstalled
}: {
  plugin: PluginDetail
  onClose: () => void
  onInstalled: () => void
}) {
  const { colors } = useTheme()
  const needsKey = plugin.manifest.mcp.filter((server) => usesKey(server.auth))
  const [secrets, setSecrets] = useState<Record<string, string>>({})
  const [result, setResult] = useState<ActionResult>({})
  const [installing, setInstalling] = useState(false)
  const updating = plugin.installed

  async function install() {
    setInstalling(true)
    const next = await installPlugin(plugin.id, secrets)
    setInstalling(false)
    setResult(next)
    if (next.message) onInstalled()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`${updating ? "Actualizar" : "Instalar"} ${plugin.name}`}
      description={`Se agregan a tu cuenta ${contentsLabel(plugin)}. Sus comandos “/” funcionan al instante y sus servidores aparecen en Conexiones. Se quitan al desinstalar.`}
      footer={
        <>
          <DialogButton onPress={onClose}>
            {result.warning ? "Cerrar" : "Cancelar"}
          </DialogButton>
          {!result.warning && (
            <DialogButton
              tone="primary"
              disabled={installing}
              onPress={install}
            >
              {updating ? "Actualizar" : "Instalar"}
            </DialogButton>
          )}
        </>
      }
    >
      {needsKey.map((server) => (
        <View
          key={server.name}
          style={styles.field}
        >
          <View style={styles.keyHead}>
            <Text
              variant="caption"
              tone="muted"
              style={styles.flex}
            >
              {server.secretLabel ?? `Clave de ${server.name}`}
            </Text>
            {server.secretUrl && (
              <Pressable
                accessibilityRole="link"
                onPress={() => Linking.openURL(server.secretUrl!)}
                style={styles.keyLink}
              >
                <Text variant="caption">Conseguirla</Text>
                <Icon
                  icon={ExternalLinkIcon}
                  size={12}
                />
              </Pressable>
            )}
          </View>
          <TextInput
            accessibilityLabel={server.secretLabel ?? `Clave de ${server.name}`}
            value={secrets[server.name] ?? ""}
            onChangeText={(value) =>
              setSecrets({ ...secrets, [server.name]: value })
            }
            secureTextEntry
            autoCapitalize="none"
            style={[
              styles.input,
              { backgroundColor: colors.sidebar, color: colors.foreground }
            ]}
          />
        </View>
      ))}
      {needsKey.length > 0 && (
        <Text
          variant="xs"
          tone="muted"
        >
          Las claves se guardan en tu cuenta y solo el servidor de{" "}
          {SITE.brand.name} las usa.
        </Text>
      )}
      {(result.error || result.warning) && <FormMessage result={result} />}
    </Dialog>
  )
}

const AUTH_LABELS = {
  none: "Sin clave",
  bearer: "Pide un token",
  header: "Pide una clave",
  oauth: "Inicias sesión en el servicio"
}

export function PluginContents({ manifest }: { manifest: Manifest }) {
  const { colors } = useTheme()
  return (
    <View style={styles.contents}>
      {manifest.skills.length > 0 && (
        <View style={styles.group}>
          <Text
            variant="caption"
            tone="muted"
            style={styles.groupTitle}
          >
            Skills
          </Text>
          {manifest.skills.map((skill) => (
            <SkillItem
              key={skill.name}
              skill={skill}
            />
          ))}
        </View>
      )}

      {manifest.mcp.length > 0 && (
        <View style={styles.group}>
          <Text
            variant="caption"
            tone="muted"
            style={styles.groupTitle}
          >
            Servidores MCP
          </Text>
          {manifest.mcp.map((server) => (
            <View
              key={server.name}
              style={[styles.item, { backgroundColor: colors.background }]}
            >
              <View style={styles.itemHead}>
                <Icon
                  icon={PlugIcon}
                  color="mutedForeground"
                />
                <Text
                  variant="label"
                  numberOfLines={1}
                  style={styles.flex}
                >
                  {server.name}
                </Text>
                <Icon
                  icon={KeyRoundIcon}
                  size={12}
                  color="mutedForeground"
                />
                <Text
                  variant="xs"
                  tone="muted"
                >
                  {AUTH_LABELS[server.auth]}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={[styles.url, { color: colors.mutedForeground }]}
              >
                {server.url}
              </Text>
            </View>
          ))}
          <View style={styles.note}>
            <Icon
              icon={ShieldQuestionIcon}
              size={14}
              color="mutedForeground"
            />
            <Text
              variant="xs"
              tone="muted"
              style={styles.flex}
            >
              Sus herramientas que pueden cambiar algo te piden permiso antes de
              usarse.
            </Text>
          </View>
        </View>
      )}
    </View>
  )
}

/** Una skill: nombre, comando, cuándo usarla y (al abrirla) sus instrucciones. */
function SkillItem({ skill }: { skill: Manifest["skills"][number] }) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)

  return (
    <View style={[styles.item, { backgroundColor: colors.background }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.itemHead}
      >
        <Icon
          icon={BookOpenIcon}
          color="mutedForeground"
        />
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Text variant="label">{skill.name}</Text>
            {skill.command && (
              <View style={[styles.command, { backgroundColor: colors.muted }]}>
                <Text style={styles.mono}>/{skill.command}</Text>
              </View>
            )}
          </View>
          {skill.description ? (
            <Text
              variant="small"
              tone="muted"
            >
              {skill.description}
            </Text>
          ) : null}
        </View>
        <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
          <Icon
            icon={ChevronDownIcon}
            color="mutedForeground"
          />
        </View>
      </Pressable>
      {open && (
        <ScrollView
          nestedScrollEnabled
          style={[styles.instructions, { backgroundColor: colors.sidebar }]}
        >
          <Text variant="small">{skill.instructions}</Text>
        </ScrollView>
      )}
    </View>
  )
}

const STATES: Record<
  PluginStatus,
  { icon: LucideIcon; title: string; text: string }
> = {
  draft: {
    icon: LockIcon,
    title: "Privada",
    text: "Solo tú la ves y ya funciona en tu cuenta. Publícala para que otros la instalen."
  },
  pending: {
    icon: ClockIcon,
    title: "En revisión",
    text: "Un administrador la está revisando. Te avisamos aquí cuando se publique."
  },
  published: {
    icon: GlobeIcon,
    title: "Publicada",
    text: "Está en Explorar para todos. Si la editas, vuelve a privada hasta que la publiques de nuevo."
  },
  rejected: {
    icon: XCircleIcon,
    title: "Rechazada",
    text: "Corrígela con la nota de revisión y envíala de nuevo."
  }
}

function AuthorPanel({
  plugin,
  onChanged
}: {
  plugin: PluginDetail
  onChanged: () => void
}) {
  const { colors } = useTheme()
  const [deleting, setDeleting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState({ text: "", error: false })
  const state = STATES[plugin.status]
  const canPublish = plugin.status === "draft" || plugin.status === "rejected"

  async function publish() {
    setBusy(true)
    const result = await submitPlugin(plugin.id)
    setBusy(false)
    setFeedback({
      text: result.error ?? result.message ?? "",
      error: Boolean(result.error)
    })
    if (!result.error) onChanged()
  }

  async function remove() {
    const result = await deletePlugin(plugin.id)
    if (result.error) return result.error
    router.replace(SITE.routes.extensions as Href)
  }

  return (
    <View style={[styles.author, { backgroundColor: colors.sidebar }]}>
      <Icon
        icon={state.icon}
        size={20}
      />
      <View style={styles.flex}>
        <Text variant="label">{state.title}</Text>
        <Text
          variant="small"
          tone="muted"
        >
          {state.text}
        </Text>
        {plugin.status === "rejected" && plugin.reviewNote && (
          <Text
            variant="small"
            tone="warning"
            style={[
              styles.reviewNote,
              { backgroundColor: alpha(colors.warning, 0.12) }
            ]}
          >
            Nota de revisión: {plugin.reviewNote}
          </Text>
        )}
        {feedback.text ? (
          <Text
            variant="small"
            tone={feedback.error ? "destructive" : "success"}
          >
            {feedback.text}
          </Text>
        ) : null}
      </View>
      <View style={styles.authorActions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Eliminar extensión"
          disabled={busy}
          onPress={() => setDeleting(true)}
          style={[styles.square, { backgroundColor: colors.background }]}
        >
          <Icon
            icon={Trash2Icon}
            color="mutedForeground"
          />
        </Pressable>
        <Button
          variant="outline"
          size="lg"
          onPress={() =>
            router.push(`${SITE.routes.extensions}/${plugin.slug}/edit` as Href)
          }
        >
          <Icon icon={PencilIcon} />
          <Text variant="label">Editar</Text>
        </Button>
        {canPublish && (
          <Button
            size="lg"
            loading={busy}
            onPress={publish}
          >
            <Icon
              icon={SendIcon}
              color="background"
            />
            <Text
              variant="label"
              tone="inverse"
            >
              {plugin.status === "rejected" ? "Enviar de nuevo" : "Publicar"}
            </Text>
          </Button>
        )}
      </View>

      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="¿Eliminar extensión?"
        confirmLabel="Eliminar"
        onConfirm={remove}
      >
        “{plugin.name}” se borra con sus skills y conexiones, también de las
        cuentas que lo instalaron.
      </ConfirmDialog>
    </View>
  )
}

/** /extensions/review: la cola de extensiones por aprobar (solo admins). */
export function ReviewScreen() {
  const { colors } = useTheme()
  const [pending, setPending] = useState<PluginDetail[] | null>(null)

  useEffect(() => {
    let cancelled = false
    getReviewQueue()
      .then((queue) => {
        if (!cancelled) setPending(queue)
      })
      .catch(() => {
        if (!cancelled) setPending([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <Page title="Revisión">
      <View>
        <Text style={TYPE.display}>Revisión</Text>
        <Text
          tone="muted"
          style={styles.description}
        >
          Lee cada skill y cada servidor antes de publicar: busca instrucciones
          engañosas y direcciones que no correspondan.
        </Text>
      </View>
      {pending === null ? (
        <ActivityIndicator color={colors.mutedForeground} />
      ) : pending.length === 0 ? (
        <Text
          variant="small"
          tone="muted"
          style={[styles.empty, { backgroundColor: colors.sidebar }]}
        >
          No hay extensiones esperando revisión.
        </Text>
      ) : (
        pending.map((plugin) => (
          <ReviewCard
            key={plugin.id}
            plugin={plugin}
            onDone={() =>
              setPending((current) =>
                (current ?? []).filter((item) => item.id !== plugin.id)
              )
            }
          />
        ))
      )}
    </Page>
  )
}

/** Rechazar pide una nota que el autor verá. */
function ReviewCard({
  plugin,
  onDone
}: {
  plugin: PluginDetail
  onDone: () => void
}) {
  const { colors } = useTheme()
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function decide(decision: "published" | "rejected") {
    setBusy(true)
    const result = await reviewPlugin(
      plugin.id,
      plugin.updatedAt,
      decision,
      note
    )
    setBusy(false)
    if (result.error) return setError(result.error)
    onDone()
  }

  return (
    <View
      style={[
        styles.shelf,
        styles.reviewCard,
        { backgroundColor: colors.sidebar }
      ]}
    >
      <View style={styles.itemHead}>
        <PluginIcon name={plugin.icon} />
        <View style={styles.flex}>
          <Text style={TYPE.dialogTitle}>
            {plugin.name}{" "}
            <Text
              variant="small"
              tone="muted"
            >
              v{plugin.version}
            </Text>
          </Text>
          <Text
            variant="xs"
            tone="muted"
          >
            {plugin.authorName} · {categoryLabel(plugin.category)} ·{" "}
            {plugin.slug}
          </Text>
          <Text
            variant="small"
            style={styles.description}
          >
            {plugin.description}
          </Text>
        </View>
      </View>
      <PluginContents manifest={plugin.manifest} />
      <TextInput
        accessibilityLabel="Nota de revisión"
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="Nota para el autor (obligatoria si lo rechazas)"
        placeholderTextColor={colors.mutedForeground}
        style={[
          styles.input,
          styles.noteInput,
          { backgroundColor: colors.background, color: colors.foreground }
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
      <View style={styles.reviewActions}>
        <Button
          variant="destructive"
          size="lg"
          disabled={busy}
          onPress={() => decide("rejected")}
        >
          Rechazar
        </Button>
        <Button
          size="lg"
          disabled={busy}
          onPress={() => decide("published")}
        >
          Aprobar y publicar
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  content: {
    width: "100%",
    maxWidth: 896,
    alignSelf: "center",
    gap: 24,
    paddingBottom: 48
  },
  shelf: { borderRadius: RADIUS.frame, padding: 12 },
  source: { borderRadius: RADIUS["2xl"], padding: 8 },
  segments: {
    flexDirection: "row",
    gap: 4,
    alignSelf: "flex-start",
    width: 256,
    borderRadius: RADIUS.lg,
    padding: 4
  },
  segment: {
    flex: 1,
    alignItems: "center",
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  header: { gap: 20 },
  headerWide: { flexDirection: "row", alignItems: "flex-start" },
  titleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  metaRow: { marginTop: 4, flexDirection: "row", alignItems: "center", gap: 4 },
  description: { marginTop: 8 },
  headerActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { gap: 6 },
  keyHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  keyLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  input: {
    height: 40,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    fontFamily: sans(400),
    fontSize: 14
  },
  contents: { gap: 24 },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4 },
  item: { borderRadius: RADIUS["2xl"], padding: 16, gap: 4 },
  itemHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  url: { fontFamily: FONTS.mono, fontSize: 12, paddingLeft: 26 },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 4
  },
  command: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 6,
    paddingVertical: 2
  },
  mono: { fontFamily: FONTS.mono, fontSize: 12 },
  instructions: {
    marginTop: 12,
    maxHeight: 288,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  author: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 16,
    borderRadius: RADIUS["2xl"],
    padding: 16
  },
  reviewNote: {
    marginTop: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  authorActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  square: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  empty: {
    borderRadius: RADIUS.frame,
    paddingHorizontal: 24,
    paddingVertical: 56,
    textAlign: "center"
  },
  reviewCard: { gap: 20, padding: 16 },
  noteInput: { height: 72, paddingVertical: 10, textAlignVertical: "top" },
  reviewActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 }
})
