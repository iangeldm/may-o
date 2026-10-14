import { useState } from "react"
import { Linking, Pressable, StyleSheet, View } from "react-native"
import {
  CheckIcon,
  ChevronDownIcon,
  EyeIcon,
  LogInIcon,
  PencilIcon,
  PlusIcon,
  PuzzleIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  ShieldQuestionIcon,
  Trash2Icon,
  XIcon
} from "lucide-react-native"
import { ConfirmDialog, DialogButton } from "@/components/dialogs"
import { Field, FormMessage } from "@/components/form"
import { StatusPill } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import {
  connectCatalog,
  deleteConnection,
  followLogin,
  reconnectConnection,
  revokeToolPermission,
  saveConnection,
  setConnectionApproval,
  testConnection
} from "@/features/plugins/api/extensions"
import { CatalogCard } from "@/features/plugins/components/views"
import { formatRelativeDate, plural } from "@/libs/format"
import { CONNECTOR_GROUPS, type CatalogConnector } from "@/libs/mcp/catalog"
import { usesKey } from "@/libs/mcp/types"
import { FONTS, RADIUS, TYPE, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import { toggleConnection } from "../api/tools"
import { catalogStatuses, connectionStatus } from "../libs/connection-status"
import {
  APPROVAL_MODES,
  connectionKey,
  requiresApproval,
  toolLabel
} from "../libs/tool-names"
import type {
  ApprovalMode,
  Connection,
  ConnectionAuth,
  ToolPermission
} from "../types"

/*
 * Mías → Conectores (web: connections-panel, connection-row,
 * connection-details, connection-dialog, connect-dialog, connector-catalog y
 * tool-permissions). Iniciar sesión en un servicio abre el navegador del
 * sistema y vuelve a la app.
 */

/** Lo que el editor muestra al abrirse. */
interface ConnectionDraft {
  id: string | null
  name: string
  url: string
  authType: ConnectionAuth
  headerName: string
  secretHint: string | null
  keyLabel?: string
  keyUrl?: string
}

const BLANK: ConnectionDraft = {
  id: null,
  name: "",
  url: "",
  authType: "none",
  headerName: "",
  secretHint: null
}

/** Con qué abrir el panel: un conector del catálogo o un servidor en blanco. */
export type ConnectStart = { catalogId: string } | { blank: true } | null

export function ConnectionsPanel({
  connections: initial,
  permissions,
  connectors,
  startWith = null,
  onChanged
}: {
  connections: Connection[]
  permissions: ToolPermission[]
  connectors: CatalogConnector[]
  startWith?: ConnectStart
  /** Tras conectar, guardar o borrar: vuelve a pedir la lista. */
  onChanged: () => void
}) {
  const { colors } = useTheme()
  const [connections, setConnections] = useState(initial)
  const start = startWithState(startWith, connectors)
  const [draft, setDraft] = useState<ConnectionDraft | null>(start.draft)
  const [connecting, setConnecting] = useState<CatalogConnector | null>(
    start.connector
  )

  // Aplica el cambio en la lista, guarda y lo deshace si falla.
  async function change(
    id: string,
    patch: Partial<Connection>,
    save: () => Promise<{ error?: string }>
  ) {
    const before = connections
    setConnections((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item))
    )
    const { error } = await save()
    if (error) {
      setConnections(before)
      return error
    }
  }

  async function remove(id: string) {
    const { error } = await deleteConnection(id)
    if (error) return error
    setConnections((current) => current.filter((item) => item.id !== id))
    onChanged()
  }

  function choose(connector: CatalogConnector) {
    if (connector.auth !== "bearer") return setConnecting(connector)
    setDraft(catalogDraft(connector))
  }

  return (
    <View style={styles.panel}>
      {connections.length > 0 && (
        <View style={[styles.shelf, { backgroundColor: colors.sidebar }]}>
          {connections.map((connection) => (
            <ConnectionRow
              key={connection.id}
              connection={connection}
              onToggle={(enabled) =>
                change(connection.id, { enabled }, () =>
                  toggleConnection(connection.id, enabled)
                )
              }
              onApprovalChange={(approval) =>
                change(connection.id, { approval }, () =>
                  setConnectionApproval(connection.id, approval)
                )
              }
              onEdit={() =>
                setDraft({
                  id: connection.id,
                  name: connection.name,
                  url: connection.url,
                  authType: connection.authType,
                  headerName: connection.headerName ?? "",
                  secretHint: connection.secretHint
                })
              }
              onDelete={() => remove(connection.id)}
              onChanged={onChanged}
            />
          ))}
        </View>
      )}

      <View
        style={[
          styles.shelf,
          styles.connect,
          { backgroundColor: colors.sidebar }
        ]}
      >
        <View style={styles.connectHead}>
          <View style={styles.flex}>
            <Text style={TYPE.dialogTitle}>
              {connections.length === 0
                ? "Conecta tus servicios"
                : "Conecta más servicios"}
            </Text>
            <Text
              variant="small"
              tone="muted"
              style={styles.connectText}
            >
              Con MCP, {SITE.brand.name} usa tus apps en el chat: busca, lee y
              actúa por ti. Funciona con los modelos que usan herramientas, y lo
              que cambia algo siempre te pide permiso.
            </Text>
          </View>
          <Button
            variant="outline"
            size="lg"
            onPress={() => setDraft(BLANK)}
          >
            <Icon icon={PlusIcon} />
            <Text variant="label">Servidor propio</Text>
          </Button>
        </View>
        <ConnectorCatalog
          connectors={connectors}
          connections={connections}
          onChoose={choose}
        />
      </View>

      <ToolPermissions
        permissions={permissions}
        connections={connections}
      />

      {draft && (
        <ConnectionDialog
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={() => {
            setDraft(null)
            onChanged()
          }}
        />
      )}
      {connecting && (
        <ConnectDialog
          connector={connecting}
          onClose={() => setConnecting(null)}
          onConnected={onChanged}
        />
      )}
    </View>
  )
}

function startWithState(
  startWith: ConnectStart,
  connectors: CatalogConnector[]
): { draft: ConnectionDraft | null; connector: CatalogConnector | null } {
  if (!startWith) return { draft: null, connector: null }
  if ("blank" in startWith) return { draft: BLANK, connector: null }
  const connector = connectors.find((item) => item.id === startWith.catalogId)
  if (!connector) return { draft: null, connector: null }
  if (connector.auth !== "bearer") return { draft: null, connector }
  return { draft: catalogDraft(connector), connector: null }
}

function catalogDraft(connector: CatalogConnector): ConnectionDraft {
  return {
    ...BLANK,
    name: connector.name,
    url: connector.url,
    authType: "bearer",
    keyLabel: connector.keyLabel,
    keyUrl: connector.keyUrl
  }
}

function ConnectorCatalog({
  connectors,
  connections,
  onChoose
}: {
  connectors: CatalogConnector[]
  connections: Connection[]
  onChoose: (connector: CatalogConnector) => void
}) {
  const statuses = catalogStatuses(connections)
  return (
    <View style={styles.groups}>
      {CONNECTOR_GROUPS.map((group) => {
        const items = connectors.filter((item) => item.group === group)
        if (items.length === 0) return null
        return (
          <View
            key={group}
            style={styles.group}
          >
            <Text
              variant="caption"
              tone="muted"
              style={styles.groupTitle}
            >
              {group}
            </Text>
            {items.map((connector) => (
              <CatalogCard
                key={connector.id}
                connector={connector}
                status={statuses[connector.id]}
                onConnect={() => onChoose(connector)}
              />
            ))}
          </View>
        )
      })}
    </View>
  )
}

function ConnectionRow({
  connection,
  onToggle,
  onApprovalChange,
  onEdit,
  onDelete,
  onChanged
}: {
  connection: Connection
  onToggle: (enabled: boolean) => Promise<string | undefined>
  onApprovalChange: (approval: ApprovalMode) => Promise<string | undefined>
  onEdit: () => void
  onDelete: () => Promise<string | undefined>
  onChanged: () => void
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState("")
  const status = connectionStatus(connection)

  // Iniciar sesión en el servicio (la primera vez o si venció).
  async function login() {
    const result = await followLogin(await reconnectConnection(connection.id))
    setError(result.error ?? "")
    if (result.message) onChanged()
  }

  let detail = plural(connection.tools.length, "herramienta", "herramientas")
  if (connection.checkedAt) {
    detail += ` · probada ${formatRelativeDate(connection.checkedAt)}`
  }
  if (connection.needsLogin) {
    detail = `Inicia sesión en ${connection.name} para usarla.`
  } else if (connection.lastError) detail = connection.lastError

  return (
    <View style={[styles.row, { backgroundColor: colors.background }]}>
      <View style={styles.rowHead}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={styles.rowMain}
        >
          <View
            style={[
              styles.chevron,
              { transform: [{ rotate: open ? "0deg" : "-90deg" }] }
            ]}
          >
            <Icon
              icon={ChevronDownIcon}
              color="mutedForeground"
            />
          </View>
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text variant="label">{connection.name}</Text>
              {connection.fromPlugin && (
                <View style={styles.nameRow}>
                  <Icon
                    icon={PuzzleIcon}
                    size={12}
                    color="mutedForeground"
                  />
                  <Text
                    variant="xs"
                    tone="muted"
                  >
                    Extensión
                  </Text>
                </View>
              )}
            </View>
            <Text
              variant="xs"
              tone="muted"
              numberOfLines={1}
            >
              {connection.url}
            </Text>
            <View style={styles.status}>
              <StatusPill tone={status.tone}>{status.label}</StatusPill>
              <Text
                variant="xs"
                tone={
                  connection.lastError && !connection.needsLogin
                    ? "destructive"
                    : "muted"
                }
                style={styles.flex}
              >
                {detail}
              </Text>
            </View>
          </View>
        </Pressable>

        <View style={styles.rowActions}>
          {connection.needsLogin && (
            <Button
              size="sm"
              onPress={login}
            >
              <Icon
                icon={LogInIcon}
                size={14}
                color="background"
              />
              <Text
                variant="caption"
                tone="inverse"
              >
                Conectar
              </Text>
            </Button>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Editar ${connection.name}`}
            onPress={onEdit}
            style={styles.iconButton}
          >
            <Icon
              icon={PencilIcon}
              color="mutedForeground"
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Eliminar ${connection.name}`}
            onPress={() => setConfirming(true)}
            style={styles.iconButton}
          >
            <Icon
              icon={Trash2Icon}
              color="mutedForeground"
            />
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: connection.enabled }}
            accessibilityLabel={`${connection.enabled ? "Apagar" : "Activar"} ${connection.name}`}
            onPress={async () =>
              setError((await onToggle(!connection.enabled)) ?? "")
            }
            style={styles.switch}
          >
            <Switch on={connection.enabled} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <Text
          variant="xs"
          tone="destructive"
          style={styles.rowError}
        >
          {error}
        </Text>
      ) : null}

      {open && (
        <ConnectionDetails
          connection={connection}
          onApprovalChange={onApprovalChange}
        />
      )}

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="¿Eliminar conexión?"
        confirmLabel="Eliminar"
        onConfirm={onDelete}
      >
        “{connection.name}” y su clave se borrarán. {SITE.brand.name} dejará de
        usar sus herramientas.
      </ConfirmDialog>
    </View>
  )
}

function ConnectionDetails({
  connection,
  onApprovalChange
}: {
  connection: Connection
  onApprovalChange: (approval: ApprovalMode) => Promise<string | undefined>
}) {
  const { colors } = useTheme()
  const [testing, setTesting] = useState(false)
  const [feedback, setFeedback] = useState("")
  const current = APPROVAL_MODES.find(
    (mode) => mode.value === connection.approval
  )

  async function retest() {
    setTesting(true)
    const result = await testConnection(connection.id)
    setTesting(false)
    setFeedback(result.error ?? result.message ?? "")
  }

  return (
    <View style={styles.details}>
      <View style={[styles.approval, { backgroundColor: colors.sidebar }]}>
        <Text
          variant="xs"
          tone="muted"
          style={styles.flex}
        >
          Pedir permiso antes de usar sus herramientas
        </Text>
        <Menu
          width={208}
          entries={APPROVAL_MODES.map((mode) => ({
            label: mode.label,
            icon: mode.value === connection.approval ? CheckIcon : undefined,
            onSelect: async () =>
              setFeedback((await onApprovalChange(mode.value)) ?? "")
          }))}
          trigger={({ onPress }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cuándo pedir permiso"
              onPress={onPress}
              style={[styles.select, { backgroundColor: colors.background }]}
            >
              <Text variant="caption">{current?.label}</Text>
              <Icon
                icon={ChevronDownIcon}
                size={12}
                color="mutedForeground"
              />
            </Pressable>
          )}
        />
      </View>

      {connection.tools.map((tool) => {
        const asks = requiresApproval({
          mode: connection.approval,
          readOnly: tool.readOnly,
          allowed: false
        })
        return (
          <View
            key={tool.name}
            style={[styles.tool, { backgroundColor: colors.sidebar }]}
          >
            <Icon
              icon={asks ? ShieldQuestionIcon : EyeIcon}
              size={14}
              color="mutedForeground"
            />
            <View style={styles.flex}>
              <Text style={styles.mono}>{tool.name}</Text>
              {tool.description ? (
                <Text
                  variant="xs"
                  tone="muted"
                  numberOfLines={2}
                >
                  {tool.description}
                </Text>
              ) : null}
            </View>
            <Text
              variant="xs"
              tone="muted"
            >
              {asks
                ? "Pide permiso"
                : tool.readOnly
                  ? "Solo lee"
                  : "Sin permiso"}
            </Text>
          </View>
        )
      })}

      <View style={styles.retest}>
        <Button
          variant="secondary"
          size="sm"
          loading={testing}
          onPress={retest}
        >
          {!testing && (
            <Icon
              icon={RefreshCwIcon}
              size={14}
            />
          )}
          <Text variant="caption">Probar conexión</Text>
        </Button>
        {feedback ? (
          <Text
            variant="xs"
            tone="muted"
            style={styles.flex}
          >
            {feedback}
          </Text>
        ) : null}
      </View>
    </View>
  )
}

const AUTH_OPTIONS: { value: ConnectionAuth; label: string }[] = [
  { value: "none", label: "Sin clave" },
  { value: "bearer", label: "Token (Bearer)" },
  { value: "header", label: "Header propio" },
  { value: "oauth", label: "Iniciar sesión" }
]

/** Al guardar, May-O se conecta y trae sus herramientas. */
function ConnectionDialog({
  draft,
  onClose,
  onSaved
}: {
  draft: ConnectionDraft
  onClose: () => void
  onSaved: () => void
}) {
  const { colors } = useTheme()
  const [name, setName] = useState(draft.name)
  const [url, setUrl] = useState(draft.url)
  const [authType, setAuthType] = useState(draft.authType)
  const [headerName, setHeaderName] = useState(draft.headerName)
  const [secret, setSecret] = useState("")
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const next = await followLogin(
      await saveConnection(draft.id, {
        name,
        url,
        authType,
        headerName,
        secret
      })
    )
    setBusy(false)
    setResult(next)
    // Con aviso también se guardó: la fila muestra por qué no respondió.
    if (!next.error) onSaved()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={draft.id ? "Editar conexión" : "Nueva conexión MCP"}
      description={`Un servidor MCP le da herramientas a ${SITE.brand.name}. Solo servidores remotos por https://.`}
    >
      <Field
        label="Nombre"
        value={name}
        onChangeText={setName}
        placeholder="Ej: DeepWiki"
        maxLength={SITE.limits.connections.nameLength}
      />
      <Field
        label="Dirección del servidor"
        value={url}
        onChangeText={setUrl}
        placeholder="https://ejemplo.com/mcp"
        keyboardType="url"
        autoCapitalize="none"
      />
      <View style={styles.field}>
        <Text
          variant="caption"
          tone="muted"
        >
          Autenticación
        </Text>
        <View style={[styles.segments, { backgroundColor: colors.sidebar }]}>
          {AUTH_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: authType === option.value }}
              onPress={() => setAuthType(option.value)}
              style={[
                styles.segment,
                authType === option.value && {
                  backgroundColor: colors.background
                }
              ]}
            >
              <Text
                variant="caption"
                tone={authType === option.value ? "default" : "muted"}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {authType === "header" && (
        <Field
          label="Nombre del header"
          value={headerName}
          onChangeText={setHeaderName}
          placeholder="X-Api-Key"
          autoCapitalize="none"
        />
      )}
      {authType === "oauth" && (
        <Text
          variant="xs"
          tone="muted"
        >
          Al guardar te llevamos al servicio para iniciar sesión. Sirve con los
          servidores que siguen el inicio de sesión del estándar MCP.
        </Text>
      )}
      {usesKey(authType) && (
        <Field
          label={draft.keyLabel ?? "Clave"}
          value={secret}
          onChangeText={setSecret}
          secureTextEntry
          autoCapitalize="none"
          placeholder={
            draft.secretHint
              ? `Guardada (${draft.secretHint}). Deja vacío para conservarla.`
              : "Pega la clave"
          }
          hint={`Solo el servidor de ${SITE.brand.name} la usa; nunca vuelve a la app.`}
        />
      )}
      {draft.keyUrl && usesKey(authType) && (
        <Text
          variant="caption"
          style={styles.underline}
          onPress={() => Linking.openURL(draft.keyUrl!)}
        >
          Dónde conseguir la clave
        </Text>
      )}
      {result.error ? <FormMessage result={result} /> : null}
      <Button
        loading={busy}
        onPress={save}
        style={styles.end}
      >
        {authType === "oauth"
          ? "Guardar e iniciar sesión"
          : "Guardar y conectar"}
      </Button>
    </Dialog>
  )
}

/** Con OAuth abre el servicio para iniciar sesión; sin clave conecta en el acto. */
function ConnectDialog({
  connector,
  onClose,
  onConnected
}: {
  connector: CatalogConnector
  onClose: () => void
  onConnected: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ActionResult>({})
  const oauth = connector.auth === "oauth"

  async function connect() {
    setBusy(true)
    const response = await followLogin(await connectCatalog(connector.id))
    setBusy(false)
    setResult({
      error: response.error ?? response.warning ?? response.info,
      message: response.message
    })
    if (response.message) onConnected()
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Conectar ${connector.name}`}
      description={
        oauth
          ? `Te llevamos a ${connector.name} para iniciar sesión y darle permiso a ${SITE.brand.name}. Al terminar, vuelves aquí automáticamente.`
          : `${connector.name} es público: se conecta sin clave.`
      }
      maxWidth={384}
      footer={
        <>
          <DialogButton onPress={onClose}>
            {result.message ? "Listo" : "Cancelar"}
          </DialogButton>
          {!result.message && (
            <DialogButton
              tone="primary"
              disabled={busy}
              onPress={connect}
            >
              {oauth ? `Iniciar sesión en ${connector.name}` : "Conectar"}
            </DialogButton>
          )}
        </>
      }
    >
      <Text
        variant="xs"
        tone="muted"
      >
        {connector.description} Las herramientas que cambian algo te piden
        permiso antes de usarse.
      </Text>
      {result.error ? (
        <Text
          variant="small"
          tone="destructive"
        >
          {result.error}
        </Text>
      ) : null}
      {result.message ? (
        <Text
          variant="small"
          tone="success"
        >
          {result.message}
        </Text>
      ) : null}
    </Dialog>
  )
}

/** Quitar una hace que vuelva a pedir permiso. */
function ToolPermissions({
  permissions,
  connections
}: {
  permissions: ToolPermission[]
  connections: Connection[]
}) {
  const { colors } = useTheme()
  const [items, setItems] = useState(permissions)
  const [error, setError] = useState("")
  const names = connections.map((connection) => ({
    key: connectionKey(connection.name),
    name: connection.name
  }))

  async function revoke(tool: string) {
    const before = items
    setItems((current) => current.filter((item) => item.tool !== tool))
    const result = await revokeToolPermission(tool)
    if (result.error) {
      setItems(before)
      setError(result.error)
    } else setError("")
  }

  return (
    <View
      style={[
        styles.shelf,
        styles.connect,
        { backgroundColor: colors.sidebar }
      ]}
    >
      <View>
        <Text style={[TYPE.dialogTitle, { fontSize: 16 }]}>Permisos</Text>
        <Text
          variant="small"
          tone="muted"
          style={styles.connectText}
        >
          Herramientas que {SITE.brand.name} usa sin preguntar porque
          respondiste “Sí, siempre”. Quítalas para que vuelva a pedir permiso.
        </Text>
      </View>
      {items.length === 0 ? (
        <Text
          variant="small"
          tone="muted"
          style={[styles.none, { backgroundColor: colors.background }]}
        >
          Ninguna todavía.
        </Text>
      ) : (
        items.map((item) => (
          <View
            key={item.tool}
            style={[styles.permission, { backgroundColor: colors.background }]}
          >
            <Icon
              icon={ShieldCheckIcon}
              color="mutedForeground"
            />
            <View style={styles.flex}>
              <Text
                variant="small"
                numberOfLines={1}
              >
                {toolLabel(item.tool, names)}
              </Text>
              <Text
                variant="xs"
                tone="muted"
              >
                Permitida {formatRelativeDate(item.createdAt)}
              </Text>
            </View>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => revoke(item.tool)}
            >
              <Icon
                icon={XIcon}
                size={14}
                color="mutedForeground"
              />
              <Text
                variant="caption"
                tone="muted"
              >
                Quitar
              </Text>
            </Button>
          </View>
        ))
      )}
      {error ? (
        <Text
          variant="xs"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  end: { alignSelf: "flex-end" },
  underline: { textDecorationLine: "underline" },
  mono: { fontFamily: FONTS.mono, fontSize: 12 },
  panel: { gap: 16 },
  shelf: { gap: 8, borderRadius: RADIUS.frame, padding: 12 },
  connect: { gap: 16, padding: 16 },
  connectHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12
  },
  connectText: { marginTop: 4 },
  groups: { gap: 24 },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4 },
  row: { borderRadius: RADIUS["2xl"] },
  rowHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 16
  },
  rowMain: { flex: 1, minWidth: 0, flexDirection: "row", gap: 12 },
  chevron: { marginTop: 2 },
  nameRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6
  },
  status: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  rowActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  switch: { marginLeft: 6, padding: 4 },
  rowError: { paddingHorizontal: 16, paddingBottom: 12, paddingLeft: 44 },
  details: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingLeft: 44
  },
  approval: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  select: {
    height: 28,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: RADIUS.md,
    paddingHorizontal: 8
  },
  tool: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  retest: { flexDirection: "row", alignItems: "center", gap: 12 },
  field: { gap: 6 },
  segments: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    borderRadius: RADIUS.lg,
    padding: 4
  },
  segment: {
    flexGrow: 1,
    alignItems: "center",
    borderRadius: RADIUS.md,
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  none: {
    borderRadius: RADIUS["2xl"],
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  permission: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS["2xl"],
    paddingHorizontal: 16,
    paddingVertical: 10
  }
})
