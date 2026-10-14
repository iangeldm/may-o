import { useEffect, useState } from "react"
import {
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputKeyPressEventData,
  View
} from "react-native"
import type { ChatStatus, FileUIPart } from "ai"
import { Image } from "expo-image"
import {
  ArrowUpIcon,
  BookOpenIcon,
  CameraIcon,
  CheckIcon,
  ClockIcon,
  CompassIcon,
  FileTextIcon,
  ImageIcon,
  PaperclipIcon,
  PlugIcon,
  PlusIcon,
  PuzzleIcon,
  ShieldCheckIcon,
  XIcon,
  ZapIcon
} from "lucide-react-native"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Menu, type MenuEntry } from "@/components/ui/menu"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import type { SkillCommand } from "@/features/skills/types"
import {
  type ConnectionSwitch,
  getConnectionSwitches,
  getSkillCommands,
  toggleConnection
} from "@/features/tools/api/tools"
import type { SettingsTab } from "@/features/user/types"
import { VoiceControls } from "@/features/voice/components/voice"
import { commandQuery, parseCommand } from "@/libs/commands"
import { haptic } from "@/libs/haptics"
import { FLOAT_SHADOW, IS_PHONE_OS, RADIUS, sans, useTheme } from "@/theme"
import {
  FILE_ERRORS,
  type PickResult,
  pickDocuments,
  pickImages,
  takePhoto
} from "../libs/pick-files"
import type { ModelChoice, PermissionMode, QueuedMessage } from "../types"
import { ModelPicker } from "./model-picker"

const { maxFiles } = SITE.limits.attachments
const NO_COMMANDS: SkillCommand[] = []
const noop = () => {}

interface ChatFormProps {
  status: ChatStatus
  choice: ModelChoice
  /** Los mensajes que esperan turno mientras la IA responde. */
  queue: { queue: QueuedMessage[]; remove: (id: string) => void }
  /** Sin clave, enviar abre Proveedores. */
  needsKey: boolean
  onNeedKey: () => void
  /** `skillId`: la skill del "/comando" con que empieza el texto, si hay. */
  onSend: (text: string, files: FileUIPart[], skillId?: string) => void
  onStop: () => void
  /** Abre esa sección de Configuración (habilidades, conectores…). */
  onOpenSettings: (tab: SettingsTab) => void
  /** El dictado empezó o terminó (el orbe del chat vacío escucha). */
  onListeningChange?: (listening: boolean) => void
  /** Sin él no hay botón de llamada (solo dictado). */
  onStartCall?: () => void
  /** Sin él no se ve el selector de permisos. */
  permission?: {
    mode: PermissionMode
    onChange: (mode: PermissionMode) => void
  }
}

/**
 * El cuadro para escribir (web: chat-form.tsx): estante redondeado con la
 * sombra "float", texto de 48 a 240px, el "+" (adjuntos, habilidades y
 * conectores), el modelo, los permisos y el botón redondo de enviar.
 */
export function ChatForm({
  status,
  choice,
  queue,
  needsKey,
  onNeedKey,
  onSend,
  onStop,
  onOpenSettings,
  onListeningChange,
  onStartCall,
  permission
}: ChatFormProps) {
  const { colors } = useTheme()
  const { model } = choice
  const [text, setText] = useState("")
  const [files, setFiles] = useState<FileUIPart[]>([])
  const [height, setHeight] = useState(48)
  const [notice, setNotice] = useState("")
  const [dialog, setDialog] = useState<"skills" | "connectors" | null>(null)
  const commands = useSkillCommands()

  const isBusy = status === "submitted" || status === "streaming"
  const command = parseCommand(text)
  const skill = command
    ? commands.find((item) => item.command === command.command)
    : undefined
  const query = commandQuery(text)
  const matches =
    query === null
      ? []
      : commands.filter(
          (item) =>
            item.command.startsWith(query) ||
            item.name.toLowerCase().includes(query)
        )
  const imagesBlocked =
    !model.vision && files.some((file) => file.mediaType.startsWith("image/"))
  const canSend = (text.trim() !== "" || files.length > 0) && !imagesBlocked

  function submit() {
    if (needsKey) return onNeedKey()
    if (!canSend) return
    setNotice("")
    onSend(text.trim(), files, skill?.id)
    setText("")
    setFiles([])
    setHeight(48)
  }

  // "/comando " al inicio del cuadro, conservando lo que ya se escribió.
  function pickCommand(name: string) {
    const rest = text.replace(/^\/\S*\s*/, "")
    setText(`/${name} ${rest}`)
  }

  async function attach(pick: (room: number) => Promise<PickResult>) {
    const room = maxFiles - files.length
    if (room <= 0) return setNotice(FILE_ERRORS.max_files)
    // En iOS el selector no abre mientras el menú todavía se está cerrando.
    if (Platform.OS === "ios") {
      await new Promise((resolve) => setTimeout(resolve, 350))
    }
    const result = await pick(room)
    setFiles((current) => [...current, ...result.files])
    setNotice(result.error ? FILE_ERRORS[result.error] : "")
  }

  // En la web, Enter envía y Shift + Enter hace otra línea.
  // Enter envía (o elige el comando "/" resaltado); Shift+Enter baja de línea.
  function onEnter() {
    if (matches.length > 0) return pickCommand(matches[0].command)
    submit()
  }

  // Solo en la web: el teléfono envía con el botón.
  function onKeyPress(
    event: NativeSyntheticEvent<
      TextInputKeyPressEventData & { shiftKey?: boolean }
    >
  ) {
    if (Platform.OS !== "web") return
    if (event.nativeEvent.key === "Enter" && !event.nativeEvent.shiftKey) {
      event.preventDefault()
      onEnter()
    }
  }

  const plusEntries: MenuEntry[] = [
    ...(model.vision
      ? [
          {
            label: "Fotos",
            icon: ImageIcon,
            onSelect: () => attach(pickImages)
          },
          {
            label: "Tomar foto",
            icon: CameraIcon,
            onSelect: () => attach(takePhoto)
          }
        ]
      : []),
    {
      label: model.vision ? "Imagen o PDF" : "Archivo PDF",
      icon: PaperclipIcon,
      onSelect: () => attach((room) => pickDocuments(room, model.vision))
    },
    "separator",
    {
      label: "Habilidades",
      icon: BookOpenIcon,
      onSelect: () => setDialog("skills")
    },
    {
      label: "Conectores",
      icon: PlugIcon,
      onSelect: () => setDialog("connectors")
    },
    {
      label: "Agregar extensiones",
      icon: PuzzleIcon,
      onSelect: () => onOpenSettings("extensions")
    }
  ]

  return (
    <View>
      {queue.queue.length > 0 && (
        <View style={styles.queue}>
          {queue.queue.map((item) => (
            <View
              key={item.id}
              style={[styles.queued, { backgroundColor: colors.sidebar }]}
            >
              <Icon
                icon={ClockIcon}
                size={14}
                color="mutedForeground"
              />
              <Text
                variant="small"
                tone="muted"
                numberOfLines={1}
                style={styles.flex}
              >
                {item.text}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quitar de la cola"
                onPress={() => queue.remove(item.id)}
                hitSlop={8}
              >
                <Icon
                  icon={XIcon}
                  size={14}
                  color="mutedForeground"
                />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {matches.length > 0 && (
        <View
          accessibilityRole="list"
          accessibilityLabel="Comandos"
          style={[
            styles.commands,
            FLOAT_SHADOW,
            { backgroundColor: colors.popover }
          ]}
        >
          <ScrollView keyboardShouldPersistTaps="always">
            {matches.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => pickCommand(item.command)}
                style={({ pressed }) => [
                  styles.commandRow,
                  pressed && { backgroundColor: colors.muted }
                ]}
              >
                <Icon
                  icon={BookOpenIcon}
                  color="mutedForeground"
                />
                <Text variant="label">/{item.command}</Text>
                <Text
                  variant="small"
                  tone="muted"
                  numberOfLines={1}
                  style={styles.flex}
                >
                  {item.description || item.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      <View
        style={[styles.box, FLOAT_SHADOW, { backgroundColor: colors.sidebar }]}
      >
        {files.length > 0 && (
          <Attachments
            files={files}
            onRemove={(index) =>
              setFiles(files.filter((_, item) => item !== index))
            }
          />
        )}

        <TextInput
          accessibilityLabel="Mensaje"
          value={text}
          onChangeText={setText}
          multiline
          placeholder={placeholderFor(needsKey, isBusy)}
          placeholderTextColor={colors.mutedForeground}
          onContentSizeChange={(event) =>
            setHeight(
              Math.min(240, Math.max(48, event.nativeEvent.contentSize.height))
            )
          }
          onKeyPress={onKeyPress}
          style={[
            styles.input,
            { color: colors.foreground, height: Math.max(48, height) }
          ]}
        />

        {skill && matches.length === 0 && (
          <View style={styles.hint}>
            <Icon
              icon={BookOpenIcon}
              size={14}
              color="mutedForeground"
            />
            <Text
              variant="caption"
              tone="muted"
            >
              Usará la skill “{skill.name}”
            </Text>
          </View>
        )}

        {(notice !== "" || imagesBlocked) && (
          <Text
            accessibilityRole="alert"
            variant="caption"
            tone="warning"
            style={styles.notice}
          >
            {imagesBlocked
              ? `${model.name} no ve imágenes. Quítalas o elige otro modelo.`
              : notice}
          </Text>
        )}

        <View style={styles.footer}>
          <View style={styles.tools}>
            <Menu
              side="top"
              width={256}
              entries={plusEntries}
              trigger={({ open, onPress }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Adjuntar y más opciones"
                  onPress={onPress}
                  hitSlop={BUTTON_SLOP}
                  style={({ pressed }) => [
                    styles.plus,
                    (pressed || open) && { backgroundColor: colors.muted }
                  ]}
                >
                  <Icon
                    icon={PlusIcon}
                    color="mutedForeground"
                  />
                </Pressable>
              )}
            />
            <ModelPicker choice={choice} />
          </View>

          <View style={styles.tools}>
            {model.tools && permission && (
              <PermissionPicker
                mode={permission.mode}
                onChange={permission.onChange}
              />
            )}
            <VoiceControls
              onTranscript={(heard) =>
                setText((current) =>
                  current ? `${current.trimEnd()} ${heard}` : heard
                )
              }
              onListeningChange={onListeningChange ?? noop}
              onStartCall={needsKey && onStartCall ? onNeedKey : onStartCall}
              onError={setNotice}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isBusy ? "Detener respuesta" : "Enviar"}
              disabled={!isBusy && !needsKey && !canSend}
              hitSlop={BUTTON_SLOP}
              onPress={() => {
                haptic(isBusy ? "warning" : "tap")
                if (isBusy) onStop()
                else submit()
              }}
              style={({ pressed }) => [
                styles.send,
                {
                  backgroundColor: colors.foreground,
                  opacity:
                    !isBusy && !needsKey && !canSend ? 0.25 : pressed ? 0.85 : 1
                }
              ]}
            >
              {isBusy ? (
                <View
                  style={[styles.stop, { backgroundColor: colors.background }]}
                />
              ) : (
                <Icon
                  icon={ArrowUpIcon}
                  color="background"
                />
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <SkillsDialog
        open={dialog === "skills"}
        commands={commands}
        onPick={(name) => {
          setDialog(null)
          pickCommand(name)
        }}
        onManage={() => {
          setDialog(null)
          onOpenSettings("skills")
        }}
        onClose={() => setDialog(null)}
      />
      {dialog === "connectors" && (
        <ConnectorsDialog
          onManage={() => {
            setDialog(null)
            onOpenSettings("connectors")
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </View>
  )
}

/** Las skills con comando, se piden una vez al montar el cuadro. */
function useSkillCommands(): SkillCommand[] {
  const [commands, setCommands] = useState<SkillCommand[]>(NO_COMMANDS)
  useEffect(() => {
    let cancelled = false
    getSkillCommands()
      .then((list) => {
        if (!cancelled) setCommands(list)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  return commands
}

/** Los adjuntos sobre el texto: la imagen en miniatura o el nombre del PDF. */
function Attachments({
  files,
  onRemove
}: {
  files: FileUIPart[]
  onRemove: (index: number) => void
}) {
  const { colors } = useTheme()

  return (
    <ScrollView
      horizontal
      accessibilityLabel="Adjuntos"
      contentContainerStyle={styles.attachments}
      showsHorizontalScrollIndicator={false}
    >
      {files.map((file, index) => (
        <View key={index}>
          {file.mediaType.startsWith("image/") ? (
            <Image
              source={{ uri: file.url }}
              accessibilityLabel={file.filename ?? "Imagen adjunta"}
              style={styles.thumb}
              contentFit="cover"
            />
          ) : (
            <View style={[styles.pdf, { backgroundColor: colors.background }]}>
              <Icon
                icon={FileTextIcon}
                size={20}
                color="mutedForeground"
              />
              <View style={styles.pdfTexts}>
                <Text
                  variant="label"
                  numberOfLines={1}
                >
                  {file.filename}
                </Text>
                <Text
                  variant="xs"
                  tone="muted"
                >
                  PDF
                </Text>
              </View>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${file.filename ?? "adjunto"}`}
            onPress={() => onRemove(index)}
            style={[
              styles.remove,
              {
                backgroundColor: colors.foreground,
                borderColor: colors.sidebar
              }
            ]}
          >
            <Icon
              icon={XIcon}
              size={12}
              color="background"
            />
          </Pressable>
        </View>
      ))}
    </ScrollView>
  )
}

const PERMISSION_MODES = [
  {
    mode: "manual" as const,
    label: "Manual",
    hint: "Pregunta antes de usar herramientas que pueden cambiar algo.",
    icon: ShieldCheckIcon
  },
  {
    mode: "auto" as const,
    label: "Automático",
    hint: "Usa las herramientas sin preguntar. Solo en chats de confianza.",
    icon: ZapIcon
  }
]

/** Cuándo pide permiso la IA en esta conversación (por defecto, Manual). */
function PermissionPicker({
  mode,
  onChange
}: {
  mode: PermissionMode
  onChange: (mode: PermissionMode) => void
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const current =
    PERMISSION_MODES.find((item) => item.mode === mode) ?? PERMISSION_MODES[0]
  const tint = mode === "auto" ? "warning" : "mutedForeground"

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Modo de permisos: ${current.label}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.permission,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        <Icon
          icon={current.icon}
          color={tint}
        />
      </Pressable>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Modo de permisos"
        maxWidth={384}
      >
        {PERMISSION_MODES.map((item) => (
          <Pressable
            key={item.mode}
            accessibilityRole="radio"
            accessibilityState={{ checked: item.mode === mode }}
            onPress={() => {
              onChange(item.mode)
              setOpen(false)
            }}
            style={({ pressed }) => [
              styles.modeRow,
              pressed && { backgroundColor: colors.muted }
            ]}
          >
            <View style={styles.modeIcon}>
              <Icon icon={item.icon} />
            </View>
            <View style={styles.flex}>
              <Text variant="label">{item.label}</Text>
              <Text
                variant="xs"
                tone="muted"
              >
                {item.hint}
              </Text>
            </View>
            {item.mode === mode && <Icon icon={CheckIcon} />}
          </Pressable>
        ))}
      </Dialog>
    </>
  )
}

/** Las skills con comando: elegir una escribe "/comando " en el cuadro. */
function SkillsDialog({
  open,
  commands,
  onPick,
  onManage,
  onClose
}: {
  open: boolean
  commands: SkillCommand[]
  onPick: (command: string) => void
  onManage: () => void
  onClose: () => void
}) {
  const { colors } = useTheme()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Habilidades"
      description="Escribe / en el cuadro para usarlas rápido."
      maxWidth={420}
    >
      {commands.length === 0 && (
        <Text
          variant="small"
          tone="muted"
        >
          Aún no tienes habilidades con comando.
        </Text>
      )}
      <View style={styles.list}>
        {commands.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            onPress={() => onPick(item.command)}
            style={({ pressed }) => [
              styles.modeRow,
              pressed && { backgroundColor: colors.muted }
            ]}
          >
            <Icon
              icon={BookOpenIcon}
              color="mutedForeground"
            />
            <Text
              variant="small"
              numberOfLines={1}
              style={styles.flex}
            >
              {item.name}
            </Text>
            <Text
              variant="xs"
              tone="muted"
            >
              /{item.command}
            </Text>
          </Pressable>
        ))}
      </View>
      <ManageRow
        label="Administrar habilidades"
        onPress={onManage}
      />
    </Dialog>
  )
}

/**
 * Tus conexiones, cada una con su interruptor: apagada, May-O no usa sus
 * herramientas. Se cargan al abrir.
 */
function ConnectorsDialog({
  onManage,
  onClose
}: {
  onManage: () => void
  onClose: () => void
}) {
  const { colors } = useTheme()
  const [list, setList] = useState<ConnectionSwitch[] | null>(null)

  useEffect(() => {
    let cancelled = false
    getConnectionSwitches()
      .then((rows) => {
        if (!cancelled) setList(rows)
      })
      .catch(() => {
        if (!cancelled) setList([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Cambia la lista primero y la devuelve si no se pudo guardar.
  async function toggle(connection: ConnectionSwitch) {
    const enabled = !connection.enabled
    const update = (value: boolean) =>
      setList((current) =>
        (current ?? []).map((item) =>
          item.id === connection.id ? { ...item, enabled: value } : item
        )
      )
    update(enabled)
    const result = await toggleConnection(connection.id, enabled)
    if (result.error) update(!enabled)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Conectores"
      description="Apagado, May-O no usa sus herramientas."
      maxWidth={420}
    >
      {list === null ? (
        <Text
          variant="small"
          tone="muted"
        >
          Cargando…
        </Text>
      ) : list.length === 0 ? (
        <Text
          variant="small"
          tone="muted"
        >
          Aún no tienes conectores.
        </Text>
      ) : (
        <View style={styles.list}>
          {list.map((connection) => (
            <Pressable
              key={connection.id}
              accessibilityRole="switch"
              accessibilityState={{ checked: connection.enabled }}
              accessibilityLabel={`Usar ${connection.name}`}
              onPress={() => toggle(connection)}
              style={({ pressed }) => [
                styles.modeRow,
                pressed && { backgroundColor: colors.muted }
              ]}
            >
              <Icon
                icon={PlugIcon}
                color="mutedForeground"
              />
              <Text
                variant="small"
                numberOfLines={1}
                style={styles.flex}
              >
                {connection.name}
              </Text>
              <Switch on={connection.enabled} />
            </Pressable>
          ))}
        </View>
      )}
      <ManageRow
        label="Administrar conectores"
        onPress={onManage}
      />
    </Dialog>
  )
}

function ManageRow({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.modeRow,
        pressed && { backgroundColor: colors.muted }
      ]}
    >
      <Icon
        icon={CompassIcon}
        color="mutedForeground"
      />
      <Text variant="small">{label}</Text>
    </Pressable>
  )
}

function placeholderFor(needsKey: boolean, isBusy: boolean): string {
  if (needsKey) return "Conecta un proveedor de IA para empezar…"
  if (isBusy) return "Escribe el siguiente mensaje; esperará su turno…"
  return "Pregunta lo que quieras o escribe / para usar una skill…"
}

// En el teléfono los botones de abajo son de 40 y su toque llega a 48.
const BUTTON = IS_PHONE_OS ? 40 : 32
const BUTTON_SLOP = IS_PHONE_OS ? 4 : undefined

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  queue: { gap: 4, marginBottom: 8 },
  queued: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  commands: {
    maxHeight: 256,
    marginBottom: 8,
    borderRadius: RADIUS.xl,
    padding: 4
  },
  commandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  box: { borderRadius: RADIUS["2xl"] },
  attachments: {
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 18,
    paddingRight: 18
  },
  thumb: { width: 56, height: 56, borderRadius: RADIUS.lg },
  pdf: {
    height: 56,
    maxWidth: 192,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  pdfTexts: { flexShrink: 1 },
  remove: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center"
  },
  input: {
    maxHeight: 240,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
    fontFamily: sans(400),
    // 17 en el teléfono: se lee mejor y iOS no hace zoom al escribir.
    fontSize: IS_PHONE_OS ? 17 : 16,
    lineHeight: 24,
    textAlignVertical: "top"
  },
  hint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 4
  },
  notice: { paddingHorizontal: 16, paddingBottom: 4 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: 8
  },
  tools: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    flexShrink: 1
  },
  plus: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  permission: {
    height: BUTTON,
    paddingHorizontal: 8,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  send: {
    width: BUTTON + 4,
    height: BUTTON + 4,
    borderRadius: (BUTTON + 4) / 2,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4
  },
  stop: { width: 12, height: 12, borderRadius: RADIUS.sm / 1.5 },
  list: { gap: 2 },
  modeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 8,
    paddingVertical: 8
  },
  modeIcon: { alignSelf: "flex-start", marginTop: 2 }
})
