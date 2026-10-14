import { type ReactNode, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router } from "expo-router"
import {
  BookOpenIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  FileCode2Icon,
  PlugIcon,
  PlusIcon,
  Trash2Icon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FormMessage } from "@/components/form"
import { Markdown } from "@/components/markdown"
import { PageBar } from "@/components/page-bar"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { plural } from "@/libs/format"
import { usesKey } from "@/libs/mcp/types"
import { FONTS, LAYOUT, RADIUS, TYPE, alpha, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import { getPlugin, savePlugin } from "../api/extensions"
import { PluginCard, PluginIcon } from "../components/cards"
import {
  type EditorMode,
  type PluginDraftState,
  usePluginDraft
} from "../hooks/use-plugin-draft"
import { CATEGORIES, ICON_NAMES } from "../libs/catalog"
import {
  type DraftServer,
  type DraftSkill,
  type PluginDraft,
  emptyDraft,
  manifestToDraft
} from "../libs/draft"
import type { Manifest } from "../libs/manifest"
import { previewSummary } from "../libs/to-plugin"
import { Segments } from "./plugin-screens"

/*
 * Crear o editar una extensión (web: sections/plugin-editor.tsx y
 * components/editor/*): el formulario y el YAML muestran lo mismo.
 */

/** /extensions/new (`?kind=skill`, `?mode=code`). */
export function NewPluginScreen({
  kind,
  mode
}: {
  kind?: string
  mode?: string
}) {
  return (
    <PluginEditor
      pluginId={null}
      initialDraft={emptyDraft()}
      wasPublished={false}
      initialMode={mode === "code" ? "code" : "form"}
      newTitle={kind === "skill" ? "Crear skill" : "Crear extensión"}
    />
  )
}

/** /extensions/<slug>/edit: solo su autor. */
export function EditPluginScreen({ slug }: { slug: string }) {
  const { colors } = useTheme()
  const [loaded, setLoaded] = useState<
    | { status: "loading" }
    | { status: "missing" }
    | { status: "ready"; id: string; draft: PluginDraft; published: boolean }
  >({ status: "loading" })

  useEffect(() => {
    let cancelled = false
    getPlugin(slug)
      .then((plugin) => {
        if (cancelled) return
        if (!plugin || !plugin.mine) return setLoaded({ status: "missing" })
        setLoaded({
          status: "ready",
          id: plugin.id,
          draft: manifestToDraft(plugin.manifest),
          published: plugin.status === "published"
        })
      })
      .catch(() => {
        if (!cancelled) setLoaded({ status: "missing" })
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  if (loaded.status === "loading") {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mutedForeground} />
      </View>
    )
  }
  if (loaded.status === "missing") {
    return (
      <View style={styles.center}>
        <Text variant="dialogTitle">No puedes editar esta extensión.</Text>
      </View>
    )
  }
  return (
    <PluginEditor
      pluginId={loaded.id}
      initialDraft={loaded.draft}
      wasPublished={loaded.published}
    />
  )
}

function PluginEditor({
  pluginId,
  initialDraft,
  wasPublished,
  initialMode = "form",
  newTitle = "Crear extensión"
}: {
  pluginId: string | null
  initialDraft: PluginDraft
  wasPublished: boolean
  initialMode?: EditorMode
  newTitle?: string
}) {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const editor = usePluginDraft(initialDraft, pluginId === null, initialMode)
  const [result, setResult] = useState<ActionResult>({})
  const [saving, setSaving] = useState(false)
  const wide = width >= LAYOUT.md
  const twoColumns = width >= LAYOUT.lg + LAYOUT.sidebarWidth

  async function save() {
    setSaving(true)
    const next = await savePlugin(pluginId, editor.text, editor.secrets())
    setSaving(false)
    setResult(next)
    if (next.slug) {
      shell.reloadLists()
      router.replace(`${SITE.routes.extensions}/${next.slug}` as Href)
    }
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title={pluginId ? "Editar extensión" : newTitle}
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
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={wide ? TYPE.displayWide : TYPE.display}>
              {pluginId ? editor.draft.name || "Editar extensión" : newTitle}
            </Text>
            <Text
              tone="muted"
              style={styles.subtitle}
            >
              Una extensión reúne skills y, si quieres, servidores MCP. Usa el
              formulario o escribe su código: los dos muestran lo mismo.
            </Text>
          </View>
          <Segments<EditorMode>
            value={editor.mode}
            options={[
              { value: "form", label: "Formulario" },
              { value: "code", label: "Código (YAML)" }
            ]}
            onChange={editor.switchMode}
          />
        </View>

        <View
          style={[
            styles.shelf,
            {
              backgroundColor: colors.sidebar,
              flexDirection: twoColumns ? "row" : "column"
            }
          ]}
        >
          <View style={styles.flex}>
            {editor.mode === "form" ? (
              <FormPanel editor={editor} />
            ) : (
              <CodePanel
                code={editor.code}
                error={editor.codeError}
                onChange={editor.changeCode}
              />
            )}
          </View>
          <View style={twoColumns ? styles.aside : undefined}>
            <EditorAside
              validation={editor.validation}
              result={result}
              saving={saving}
              onSave={save}
              wasPublished={wasPublished}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  )
}

function Labeled({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}) {
  return (
    <View style={styles.field}>
      <Text
        variant="caption"
        tone="muted"
      >
        {label}
      </Text>
      {children}
      {hint ? (
        <Text
          variant="xs"
          tone="muted"
        >
          {hint}
        </Text>
      ) : null}
    </View>
  )
}

function Input({ multiline, style, ...props }: TextInputProps) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  return (
    <TextInput
      placeholderTextColor={colors.mutedForeground}
      multiline={multiline}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.input,
        {
          backgroundColor: focused ? colors.muted : colors.sidebar,
          color: colors.foreground
        },
        multiline && styles.textarea,
        style
      ]}
      {...props}
    />
  )
}

function FormPanel({ editor }: { editor: PluginDraftState }) {
  const { draft } = editor
  return (
    <View style={styles.form}>
      <GeneralFields editor={editor} />

      <View style={styles.group}>
        <View style={styles.groupHead}>
          <Text variant="label">Skills</Text>
          <Text
            variant="small"
            tone="muted"
          >
            Instrucciones que {SITE.brand.name} sigue cuando sirven o cuando
            escribes su comando con “/”.
          </Text>
        </View>
        {draft.skills.map((skill) => (
          <SkillFields
            key={skill.key}
            skill={skill}
            onChange={(patch) => editor.updateSkill(skill.key, patch)}
            onRemove={() => editor.removeSkill(skill.key)}
          />
        ))}
        <AddButton onPress={editor.addSkill}>Agregar skill</AddButton>
      </View>

      <View style={styles.group}>
        <View style={styles.groupHead}>
          <Text variant="label">Servidores MCP (opcional)</Text>
          <Text
            variant="small"
            tone="muted"
          >
            Le dan herramientas a la IA: buscar, consultar una app, actuar. Solo
            servidores públicos por https://.
          </Text>
        </View>
        {draft.mcp.map((server) => (
          <ServerFields
            key={server.key}
            server={server}
            onChange={(patch) => editor.updateServer(server.key, patch)}
            onRemove={() => editor.removeServer(server.key)}
          />
        ))}
        <AddButton onPress={editor.addServer}>Agregar servidor MCP</AddButton>
      </View>
    </View>
  )
}

function AddButton({
  onPress,
  children
}: {
  onPress: () => void
  children: string
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.addButton,
        {
          backgroundColor: pressed
            ? colors.background
            : alpha(colors.background, 0.6)
        }
      ]}
    >
      <Icon
        icon={PlusIcon}
        color="mutedForeground"
      />
      <Text
        variant="label"
        tone="muted"
      >
        {children}
      </Text>
    </Pressable>
  )
}

function GeneralFields({ editor }: { editor: PluginDraftState }) {
  const { colors } = useTheme()
  const { draft, setField } = editor
  const [technical, setTechnical] = useState(false)
  const category = CATEGORIES.find((item) => item.id === draft.category)

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <Text variant="label">El plugin</Text>
      <Labeled label="Nombre">
        <Input
          value={draft.name}
          onChangeText={(value) => setField("name", value)}
          placeholder="Ej: Tutor de idiomas"
          maxLength={SITE.limits.plugins.nameLength}
        />
      </Labeled>
      <Labeled
        label="Qué hace"
        hint={`Se muestra en el marketplace. De 10 a ${SITE.limits.plugins.descriptionLength} caracteres.`}
      >
        <Input
          value={draft.description}
          onChangeText={(value) => setField("description", value)}
          placeholder="Ej: Practica conversación en otro idioma y corrige tus errores."
          maxLength={SITE.limits.plugins.descriptionLength}
          multiline
          style={styles.short}
        />
      </Labeled>
      <Labeled label="Categoría">
        <Menu
          width={240}
          entries={CATEGORIES.map((item) => ({
            label: item.label,
            onSelect: () => setField("category", item.id)
          }))}
          trigger={({ onPress }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Categoría"
              onPress={onPress}
              style={[
                styles.input,
                styles.select,
                { backgroundColor: colors.sidebar }
              ]}
            >
              <Text variant="small">{category?.label ?? draft.category}</Text>
            </Pressable>
          )}
        />
      </Labeled>
      <Labeled label="Ícono">
        <View
          accessibilityRole="radiogroup"
          style={styles.icons}
        >
          {ICON_NAMES.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ checked: draft.icon === name }}
              accessibilityLabel={name}
              onPress={() => setField("icon", name)}
              style={[
                styles.iconChoice,
                draft.icon === name && { borderColor: colors.foreground }
              ]}
            >
              <PluginIcon name={name} />
            </Pressable>
          ))}
        </View>
      </Labeled>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: technical }}
        onPress={() => setTechnical(!technical)}
        style={styles.technical}
      >
        <View style={{ transform: [{ rotate: technical ? "90deg" : "0deg" }] }}>
          <Icon
            icon={ChevronRightIcon}
            size={14}
            color="mutedForeground"
          />
        </View>
        <Text
          variant="caption"
          tone="muted"
        >
          Detalles técnicos
        </Text>
      </Pressable>
      {technical && (
        <>
          <Labeled
            label="Slug"
            hint="Su dirección en el marketplace."
          >
            <Input
              value={draft.slug}
              onChangeText={(value) => setField("slug", value)}
              placeholder="tutor-de-idiomas"
              autoCapitalize="none"
              maxLength={SITE.limits.plugins.slugLength}
            />
          </Labeled>
          <Labeled
            label="Versión"
            hint="Súbela al publicar cambios."
          >
            <Input
              value={draft.version}
              onChangeText={(value) => setField("version", value)}
              placeholder="1.0.0"
              autoCapitalize="none"
            />
          </Labeled>
          <Labeled label="Sitio web (opcional)">
            <Input
              value={draft.homepage}
              onChangeText={(value) => setField("homepage", value)}
              placeholder="https://…"
              keyboardType="url"
              autoCapitalize="none"
            />
          </Labeled>
        </>
      )}
    </View>
  )
}

function CardHead({
  icon,
  title,
  command,
  removeLabel,
  onRemove
}: {
  icon: typeof BookOpenIcon
  title: string
  command?: string
  removeLabel: string
  onRemove: () => void
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.cardHead}>
      <Icon
        icon={icon}
        color="mutedForeground"
      />
      <Text
        variant="label"
        numberOfLines={1}
        style={styles.flex}
      >
        {title}
        {command ? (
          <Text style={[styles.mono, { color: colors.mutedForeground }]}>
            {"  "}/{command}
          </Text>
        ) : null}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={removeLabel}
        onPress={onRemove}
        style={styles.remove}
      >
        <Icon
          icon={Trash2Icon}
          color="mutedForeground"
        />
      </Pressable>
    </View>
  )
}

function SkillFields({
  skill,
  onChange,
  onRemove
}: {
  skill: DraftSkill
  onChange: (patch: Partial<DraftSkill>) => void
  onRemove: () => void
}) {
  const { colors } = useTheme()
  const [preview, setPreview] = useState<"write" | "preview">("write")

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <CardHead
        icon={BookOpenIcon}
        title={skill.name || "Skill sin nombre"}
        command={skill.command}
        removeLabel="Quitar esta skill"
        onRemove={onRemove}
      />
      <Labeled label="Nombre">
        <Input
          value={skill.name}
          onChangeText={(name) => onChange({ name })}
          placeholder="Ej: Practicar conversación"
          maxLength={SITE.limits.skills.nameLength}
        />
      </Labeled>
      <Labeled label="Comando (opcional)">
        <View
          style={[
            styles.input,
            styles.command,
            { backgroundColor: colors.sidebar }
          ]}
        >
          <Text tone="muted">/</Text>
          <TextInput
            accessibilityLabel="Comando"
            value={skill.command}
            onChangeText={(value) => onChange({ command: value.toLowerCase() })}
            placeholder="practicar"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            maxLength={24}
            style={[styles.commandInput, { color: colors.foreground }]}
          />
        </View>
      </Labeled>
      <Labeled
        label="Qué hace y cuándo usarla"
        hint="La IA solo lee esto para decidir si la usa: di qué entrega y «Úsala cuando…»."
      >
        <Input
          value={skill.description}
          onChangeText={(description) => onChange({ description })}
          placeholder="Ej: Conversa en el idioma que practicas. Úsala cuando quieras practicar."
          maxLength={SITE.limits.skills.descriptionLength}
        />
      </Labeled>
      <View style={styles.field}>
        <View style={styles.instructionsHead}>
          <Text
            variant="caption"
            tone="muted"
            style={styles.flex}
          >
            Instrucciones (Markdown)
          </Text>
          <Segments
            value={preview}
            options={[
              { value: "write", label: "Escribir" },
              { value: "preview", label: "Vista previa" }
            ]}
            onChange={setPreview}
          />
        </View>
        {preview === "write" ? (
          <Input
            accessibilityLabel="Instrucciones"
            value={skill.instructions}
            onChangeText={(instructions) => onChange({ instructions })}
            placeholder={
              "Qué debe hacer la IA, paso a paso:\n- Responde en el idioma que practica.\n- Corrige sus errores al final."
            }
            maxLength={SITE.limits.skills.instructionsLength}
            multiline
            style={styles.mono}
          />
        ) : (
          <View style={[styles.preview, { backgroundColor: colors.sidebar }]}>
            {skill.instructions.trim() ? (
              <Markdown text={skill.instructions} />
            ) : (
              <Text
                variant="small"
                tone="muted"
              >
                Nada que mostrar aún.
              </Text>
            )}
          </View>
        )}
      </View>
      {/* Los archivos se conservan al editar aquí; se cambian en la vista de código. */}
      {skill.files.length > 0 && (
        <Text
          variant="caption"
          tone="muted"
        >
          {plural(skill.files.length, "archivo de apoyo", "archivos de apoyo")}{" "}
          ({skill.files.map((file) => file.path).join(", ")}). Edítalos en la
          vista de código.
        </Text>
      )}
    </View>
  )
}

const AUTH_OPTIONS: { value: DraftServer["auth"]; label: string }[] = [
  { value: "none", label: "Sin clave" },
  { value: "bearer", label: "Token" },
  { value: "header", label: "Header" },
  { value: "oauth", label: "Iniciar sesión" }
]

function ServerFields({
  server,
  onChange,
  onRemove
}: {
  server: DraftServer
  onChange: (patch: Partial<DraftServer>) => void
  onRemove: () => void
}) {
  const { colors } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <CardHead
        icon={PlugIcon}
        title={server.name || "Servidor sin nombre"}
        removeLabel="Quitar este servidor"
        onRemove={onRemove}
      />
      <Labeled label="Nombre">
        <Input
          value={server.name}
          onChangeText={(name) => onChange({ name })}
          placeholder="Ej: DeepWiki"
          maxLength={SITE.limits.plugins.serverNameLength}
        />
      </Labeled>
      <Labeled label="Dirección">
        <Input
          value={server.url}
          onChangeText={(url) => onChange({ url })}
          placeholder="https://ejemplo.com/mcp"
          keyboardType="url"
          autoCapitalize="none"
        />
      </Labeled>
      <Labeled label="Autenticación">
        <Segments
          value={server.auth}
          options={AUTH_OPTIONS}
          onChange={(auth) => onChange({ auth })}
        />
      </Labeled>
      {usesKey(server.auth) && (
        <>
          {server.auth === "header" && (
            <Labeled label="Nombre del header">
              <Input
                value={server.headerName}
                onChangeText={(headerName) => onChange({ headerName })}
                placeholder="X-Api-Key"
                autoCapitalize="none"
              />
            </Labeled>
          )}
          <Labeled
            label="Cómo se pide la clave"
            hint="Lo ve quien instale tu extensión."
          >
            <Input
              value={server.secretLabel}
              onChangeText={(secretLabel) => onChange({ secretLabel })}
              placeholder="Ej: Clave de DeepL"
              maxLength={SITE.limits.plugins.secretLabelLength}
            />
          </Labeled>
          <Labeled label="Dónde conseguirla (opcional)">
            <Input
              value={server.secretUrl}
              onChangeText={(secretUrl) => onChange({ secretUrl })}
              placeholder="https://…"
              keyboardType="url"
              autoCapitalize="none"
            />
          </Labeled>
          <Labeled
            label="Tu clave"
            hint="Solo para usarlo en tu cuenta. No se publica ni aparece en el código. Déjala vacía para conservar la guardada."
          >
            <Input
              value={server.secret}
              onChangeText={(secret) => onChange({ secret })}
              secureTextEntry
              autoCapitalize="none"
            />
          </Labeled>
        </>
      )}
    </View>
  )
}

function CodePanel({
  code,
  error,
  onChange
}: {
  code: string
  error: string
  onChange: (code: string) => void
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.field}>
      <View style={styles.codeHead}>
        <View style={styles.codeName}>
          <Icon
            icon={FileCode2Icon}
            size={14}
            color="mutedForeground"
          />
          <Text
            variant="caption"
            tone="muted"
          >
            extension.yaml
          </Text>
        </View>
        <Text
          variant="xs"
          tone="muted"
          style={styles.underline}
          onPress={() =>
            Linking.openURL(
              `${SITE.site.repository}/blob/master/docs/plugins.md`
            )
          }
        >
          Guía del formato
        </Text>
      </View>
      <TextInput
        accessibilityLabel="Código de la extensión (YAML)"
        value={code}
        onChangeText={onChange}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        maxLength={SITE.limits.plugins.manifestChars}
        style={[
          styles.code,
          { backgroundColor: colors.background, color: colors.foreground }
        ]}
      />
      {error ? (
        <Text
          accessibilityRole="alert"
          variant="xs"
          tone="destructive"
        >
          {error} Corrígelo para volver al formulario.
        </Text>
      ) : null}
    </View>
  )
}

function EditorAside({
  validation,
  result,
  saving,
  onSave,
  wasPublished
}: {
  validation: { manifest: Manifest } | { errors: string[] }
  result: ActionResult
  saving: boolean
  onSave: () => void
  wasPublished: boolean
}) {
  const { colors } = useTheme()
  const ready = "manifest" in validation

  return (
    <View style={styles.asideBody}>
      {ready ? (
        <>
          <View
            style={[
              styles.ready,
              { backgroundColor: alpha(colors.success, 0.1) }
            ]}
          >
            <Icon
              icon={CircleCheckIcon}
              color="success"
            />
            <Text
              variant="label"
              tone="success"
            >
              Listo para guardar
            </Text>
          </View>
          <PluginCard
            plugin={previewSummary(validation.manifest)}
            preview
          />
        </>
      ) : (
        <View
          style={[
            styles.problems,
            { backgroundColor: alpha(colors.destructive, 0.1) }
          ]}
        >
          <View style={styles.codeName}>
            <Icon
              icon={CircleAlertIcon}
              color="destructive"
            />
            <Text
              variant="label"
              tone="destructive"
            >
              {plural(
                validation.errors.length,
                "cosa por completar",
                "cosas por completar"
              )}
            </Text>
          </View>
          {validation.errors.slice(0, 10).map((error) => (
            <Text
              key={error}
              style={[styles.mono, { color: colors.destructive }]}
            >
              {error}
            </Text>
          ))}
        </View>
      )}
      <FormMessage result={result} />
      <Button
        size="lg"
        disabled={!ready}
        loading={saving}
        onPress={onSave}
      >
        Guardar
      </Button>
      <Text
        variant="xs"
        tone="muted"
      >
        {wasPublished
          ? "Al guardar, vuelve a ser privada hasta que la publiques de nuevo. Quien ya la instaló conserva su versión."
          : "Queda privada y funciona al instante en tu cuenta. Publicarla para los demás es opcional."}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24
  },
  underline: { textDecorationLine: "underline" },
  mono: { fontFamily: FONTS.mono, fontSize: 13 },
  content: {
    width: "100%",
    maxWidth: 1152,
    alignSelf: "center",
    gap: 24,
    paddingBottom: 48
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 16
  },
  subtitle: { marginTop: 8, maxWidth: 672 },
  shelf: { gap: 24, borderRadius: RADIUS.frame, padding: 12 },
  aside: { width: 320 },
  form: { gap: 24 },
  group: { gap: 12 },
  groupHead: { paddingHorizontal: 4 },
  card: { gap: 16, borderRadius: RADIUS["2xl"], padding: 20 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  remove: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  field: { gap: 6 },
  input: {
    height: 40,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    fontFamily: sans(400),
    fontSize: 14
  },
  textarea: {
    height: 176,
    paddingVertical: 10,
    lineHeight: 22,
    textAlignVertical: "top"
  },
  short: { height: 72 },
  select: { justifyContent: "center" },
  icons: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  iconChoice: { borderWidth: 2, borderColor: "transparent", borderRadius: 14 },
  technical: { flexDirection: "row", alignItems: "center", gap: 4 },
  command: { flexDirection: "row", alignItems: "center" },
  commandInput: {
    flex: 1,
    height: "100%",
    fontFamily: sans(400),
    fontSize: 14
  },
  instructionsHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  preview: {
    minHeight: 160,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  addButton: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADIUS["2xl"]
  },
  codeHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 4
  },
  codeName: { flexDirection: "row", alignItems: "center", gap: 8 },
  code: {
    minHeight: 576,
    borderRadius: RADIUS["2xl"],
    padding: 20,
    fontFamily: FONTS.mono,
    fontSize: 13,
    lineHeight: 22,
    textAlignVertical: "top"
  },
  asideBody: { gap: 16 },
  ready: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS["2xl"],
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  problems: { gap: 4, borderRadius: RADIUS["2xl"], padding: 16 }
})
