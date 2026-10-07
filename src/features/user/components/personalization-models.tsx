import { useState } from "react"
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native"
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react-native"
import { Field, FormMessage } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import { type ModelInfo, modelTraits } from "@/libs/ai/models"
import { findProvider } from "@/libs/ai/providers"
import { formatRelativeDate } from "@/libs/format"
import { FONTS, RADIUS, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import type { Profile } from "@/types/profile"
import {
  updateHiddenModels,
  updateMemory,
  updateModelFilter,
  updatePreferences
} from "../api/settings"
import { AutoSaveSwitch, SwitchRow, TabEmpty, TabSection } from "./tab-parts"

const LIMITS = SITE.limits.personalization

/** Personalización: sobre ti, instrucciones, los valores por defecto y la memoria. */
export function PersonalizationTab({
  profile,
  models,
  onSaved
}: {
  profile: Profile
  models: ModelInfo[]
  onSaved: () => void
}) {
  const [nickname, setNickname] = useState(profile.nickname)
  const [occupation, setOccupation] = useState(profile.occupation)
  const [about, setAbout] = useState(profile.about)
  const [systemPrompt, setSystemPrompt] = useState(profile.systemPrompt)
  const [defaultModel, setDefaultModel] = useState(profile.defaultModel)
  const [defaultEffort, setDefaultEffort] = useState<Effort>(
    profile.defaultEffort
  )
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const next = await updatePreferences({
      nickname,
      occupation,
      about,
      systemPrompt,
      defaultModel,
      defaultEffort
    })
    setBusy(false)
    setResult(next)
    if (!next.error) onSaved()
  }

  return (
    <>
      <TabSection
        title="Sobre ti"
        description="La IA lo tiene en cuenta en cada conversación. Todo es opcional."
      >
        <Field
          label="¿Cómo quieres que te llame?"
          value={nickname}
          onChangeText={setNickname}
          placeholder="Ej: Angel"
          maxLength={LIMITS.nicknameMaxLength}
        />
        <Field
          label="¿A qué te dedicas?"
          value={occupation}
          onChangeText={setOccupation}
          placeholder="Ej: Estudiante de ingeniería"
          maxLength={LIMITS.occupationMaxLength}
        />
        <Field
          label="Más sobre ti"
          value={about}
          onChangeText={setAbout}
          placeholder="Intereses, en qué estás trabajando, lo que quieras que sepa."
          maxLength={LIMITS.textMaxLength}
          multiline
        />
      </TabSection>

      <TabSection
        title="Instrucciones"
        description="Cómo quieres que responda la IA: tono, formato, largo…"
      >
        <Field
          label="Instrucciones personalizadas"
          value={systemPrompt}
          onChangeText={setSystemPrompt}
          placeholder="Ej: Respóndeme con ejemplos cortos y en español."
          maxLength={LIMITS.textMaxLength}
          multiline
        />
      </TabSection>

      <TabSection
        title="Al empezar una conversación"
        description="Puedes cambiarlos en cualquier momento desde el cuadro de texto."
      >
        <ModelSelect
          models={models}
          value={defaultModel}
          onChange={setDefaultModel}
        />
        <EffortSegments
          value={defaultEffort}
          onChange={setDefaultEffort}
        />
      </TabSection>

      <View style={styles.saveRow}>
        <FormMessage result={result} />
        <Button
          loading={busy}
          onPress={save}
          style={styles.end}
        >
          Guardar preferencias
        </Button>
      </View>

      <MemorySection
        profile={profile}
        onSaved={onSaved}
      />
    </>
  )
}

/** El modelo por defecto: un campo que abre la lista para elegir. */
function ModelSelect({
  models,
  value,
  onChange
}: {
  models: ModelInfo[]
  value: string
  onChange: (id: string) => void
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const current = models.find((model) => model.id === value)
  const label = (model: ModelInfo) =>
    `${model.name} · ${findProvider(model.source)?.name ?? model.source}`
  const search = query.trim().toLowerCase()
  const shown = search
    ? models.filter((model) => label(model).toLowerCase().includes(search))
    : models

  return (
    <View style={styles.field}>
      <Text
        variant="caption"
        tone="muted"
      >
        Modelo por defecto
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Modelo por defecto"
        onPress={() => setOpen(true)}
        style={[styles.select, { backgroundColor: colors.sidebar }]}
      >
        <Text
          variant="small"
          numberOfLines={1}
          style={styles.flex}
        >
          {current ? label(current) : value}
        </Text>
        <Icon
          icon={ChevronDownIcon}
          color="mutedForeground"
        />
      </Pressable>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Modelo por defecto"
        tall
        bare
      >
        <View style={[styles.search, { borderColor: colors.border }]}>
          <Icon
            icon={SearchIcon}
            color="mutedForeground"
          />
          <TextInput
            accessibilityLabel="Buscar modelo"
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar modelo o proveedor…"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[styles.searchInput, { color: colors.foreground }]}
          />
        </View>
        <FlatList
          data={shown}
          keyExtractor={(model) => model.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: item.id === value }}
              onPress={() => {
                onChange(item.id)
                setOpen(false)
              }}
              style={({ pressed }) => [
                styles.option,
                (pressed || item.id === value) && {
                  backgroundColor: colors.muted
                }
              ]}
            >
              <Text
                variant="small"
                numberOfLines={1}
                style={styles.flex}
              >
                {label(item)}
              </Text>
              {item.id === value && <Icon icon={CheckIcon} />}
            </Pressable>
          )}
        />
      </Dialog>
    </View>
  )
}

/** Bajo, Medio o Alto, como el control de la web. */
function EffortSegments({
  value,
  onChange
}: {
  value: Effort
  onChange: (effort: Effort) => void
}) {
  const { colors } = useTheme()
  return (
    <View style={styles.field}>
      <Text
        variant="caption"
        tone="muted"
      >
        Esfuerzo de razonamiento por defecto
      </Text>
      <View
        accessibilityRole="radiogroup"
        style={[styles.segments, { backgroundColor: colors.muted }]}
      >
        {EFFORTS.map((effort) => {
          const active = effort.value === value
          return (
            <Pressable
              key={effort.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => onChange(effort.value)}
              style={[
                styles.segment,
                active && { backgroundColor: colors.background }
              ]}
            >
              <Text
                variant="caption"
                tone={active ? "default" : "muted"}
              >
                {effort.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/**
 * Lo que la IA recuerda de ti entre conversaciones: se escribe sola al
 * conversar; aquí se lee, se corrige, se borra o se apaga.
 */
function MemorySection({
  profile,
  onSaved
}: {
  profile: Profile
  onSaved: () => void
}) {
  const { colors } = useTheme()
  const [enabled, setEnabled] = useState(profile.memoryEnabled)
  const [memory, setMemory] = useState(profile.memory)
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState<"save" | "clear" | null>(null)

  async function save(clear = false) {
    setBusy(clear ? "clear" : "save")
    const next = await updateMemory({ memory, enabled, clear })
    setBusy(null)
    setResult(next)
    if (!next.error) {
      if (clear) setMemory("")
      onSaved()
    }
  }

  return (
    <TabSection
      title="Memoria"
      description={`${SITE.brand.name} anota lo importante de tus conversaciones (tus gustos, tu trabajo, tus proyectos) para no preguntártelo otra vez. Nunca guarda claves ni datos de pago.`}
    >
      <SwitchRow
        label="Usar memoria"
        hint="Apagada, no la lee ni la actualiza."
        on={enabled}
        onToggle={() => setEnabled(!enabled)}
      />
      <View style={styles.field}>
        <View style={styles.memoryHead}>
          <Text
            variant="caption"
            tone="muted"
          >
            Lo que recuerda
          </Text>
          {profile.memoryUpdatedAt && (
            <Text
              variant="xs"
              tone="muted"
            >
              Actualizada {formatRelativeDate(profile.memoryUpdatedAt)}
            </Text>
          )}
        </View>
        <TextInput
          accessibilityLabel="Lo que recuerda"
          value={memory}
          onChangeText={setMemory}
          maxLength={LIMITS.memoryChars}
          multiline
          placeholder="Aún no recuerda nada. Se llena sola a medida que conversas."
          placeholderTextColor={colors.mutedForeground}
          style={[
            styles.memory,
            { backgroundColor: colors.sidebar, color: colors.foreground }
          ]}
        />
      </View>
      <FormMessage result={result} />
      <View style={styles.buttons}>
        {profile.memory !== "" && (
          <Button
            variant="destructive"
            loading={busy === "clear"}
            onPress={() => save(true)}
          >
            Borrar memoria
          </Button>
        )}
        <Button
          loading={busy === "save"}
          onPress={() => save()}
        >
          Guardar memoria
        </Button>
      </View>
    </TabSection>
  )
}

/**
 * Modelos: qué modelos se ven al elegir uno, con un switch por modelo y
 * agrupados por proveedor. Se guardan solo los ocultos.
 */
export function ModelsTab({
  profile,
  models,
  onOpenProviders,
  onSaved
}: {
  profile: Profile
  models: ModelInfo[]
  onOpenProviders: () => void
  onSaved: () => void
}) {
  const { colors } = useTheme()
  const [hidden, setHidden] = useState(profile.hiddenModels)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")

  if (profile.providers.length === 0) {
    return (
      <TabEmpty>
        Aún no tienes proveedores.{" "}
        <Text
          variant="label"
          style={styles.underline}
          onPress={onOpenProviders}
        >
          Conecta uno en Proveedores
        </Text>{" "}
        y aquí eliges qué modelos ver.
      </TabEmpty>
    )
  }

  // Se ve al instante; si no se guarda, vuelve a como estaba.
  async function save(next: string[]) {
    const previous = hidden
    setHidden(next)
    const result = await updateHiddenModels(next)
    setError(result.error ?? "")
    if (result.error) setHidden(previous)
    else onSaved()
  }

  function setVisible(ids: string[], visible: boolean) {
    const rest = hidden.filter((id) => !ids.includes(id))
    save(visible ? rest : [...rest, ...ids])
  }

  const search = query.trim().toLowerCase()
  const groups = groupBySource(models)
    .map((group) => ({
      ...group,
      shown: search
        ? group.models.filter((model) =>
            `${model.name} ${model.id}`.toLowerCase().includes(search)
          )
        : group.models
    }))
    .filter((group) => group.shown.length > 0)

  return (
    <>
      <AutoSaveSwitch
        title="Dónde se aplica"
        label="Ocultarlos también en la Batalla de modelos"
        hint="Siempre se ocultan en el chat y en los proyectos. Apagado, la batalla muestra todos tus modelos."
        initial={profile.hideModelsInBattle}
        save={updateModelFilter}
        onSaved={onSaved}
      />

      <TabSection
        title="Tus modelos"
        description="Apaga los que no uses: dejan de salir en el selector. Los modelos nuevos aparecen encendidos."
      >
        <View style={[styles.select, { backgroundColor: colors.sidebar }]}>
          <Icon
            icon={SearchIcon}
            color="mutedForeground"
          />
          <TextInput
            accessibilityLabel="Buscar un modelo"
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar un modelo"
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[styles.searchInput, { color: colors.foreground }]}
          />
        </View>

        <FormMessage result={{ error }} />

        {groups.length === 0 ? (
          <TabEmpty>Ningún modelo coincide con “{query.trim()}”.</TabEmpty>
        ) : (
          <View style={styles.groups}>
            {groups.map((group) => (
              <ProviderGroup
                key={`${group.source}-${search ? "search" : "list"}`}
                source={group.source}
                total={group.models}
                shown={group.shown}
                hidden={hidden}
                initiallyOpen={search.length > 0}
                onToggle={(id, visible) => setVisible([id], visible)}
                onAll={(visible) =>
                  setVisible(
                    group.models.map((model) => model.id),
                    visible
                  )
                }
              />
            ))}
          </View>
        )}
      </TabSection>
    </>
  )
}

function groupBySource(models: ModelInfo[]) {
  const groups = new Map<ModelInfo["source"], ModelInfo[]>()
  for (const model of models) {
    groups.set(model.source, [...(groups.get(model.source) ?? []), model])
  }
  return [...groups.entries()].map(([source, list]) => ({
    source,
    models: list
  }))
}

function ProviderGroup({
  source,
  total,
  shown,
  hidden,
  initiallyOpen,
  onToggle,
  onAll
}: {
  source: ModelInfo["source"]
  total: ModelInfo[]
  shown: ModelInfo[]
  hidden: string[]
  initiallyOpen: boolean
  onToggle: (id: string, visible: boolean) => void
  onAll: (visible: boolean) => void
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(initiallyOpen)
  const name = findProvider(source)?.name ?? source
  const visibleCount = total.filter(
    (model) => !hidden.includes(model.id)
  ).length

  return (
    <View style={[styles.group, { backgroundColor: colors.sidebar }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [
          styles.groupHead,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        <View style={[styles.logo, { backgroundColor: colors.background }]}>
          <Text style={{ fontFamily: sans(700), fontSize: 12 }}>
            {name.charAt(0)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="label">{name}</Text>
          <Text
            variant="xs"
            tone="muted"
          >
            {visibleCount} de {total.length} visibles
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
        <View style={styles.groupBody}>
          <View style={styles.groupActions}>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => onAll(true)}
            >
              Mostrar todos
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onPress={() => onAll(false)}
            >
              Ocultar todos
            </Button>
          </View>
          {shown.map((model) => {
            const on = !hidden.includes(model.id)
            return (
              <Pressable
                key={model.id}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Mostrar ${model.name}`}
                onPress={() => onToggle(model.id, !on)}
                style={({ pressed }) => [
                  styles.modelRow,
                  pressed && { backgroundColor: colors.muted }
                ]}
              >
                <View style={styles.flex}>
                  <Text
                    variant="small"
                    numberOfLines={1}
                  >
                    {model.name}
                  </Text>
                  <Text
                    variant="xs"
                    tone="muted"
                    numberOfLines={1}
                  >
                    {[model.free ? "Gratis" : "", ...modelTraits(model)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </View>
                <Switch on={on} />
              </Pressable>
            )
          })}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  end: { alignSelf: "flex-end" },
  saveRow: { gap: 12 },
  field: { gap: 6 },
  select: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  search: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  searchInput: { flex: 1, height: "100%", fontFamily: sans(400), fontSize: 14 },
  listContent: { padding: 8 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10,
    paddingVertical: 10
  },
  segments: {
    flexDirection: "row",
    gap: 2,
    borderRadius: RADIUS.lg,
    padding: 2
  },
  segment: {
    flex: 1,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.md
  },
  memoryHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 8
  },
  memory: {
    minHeight: 176,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 20,
    textAlignVertical: "top"
  },
  buttons: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  underline: { textDecorationLine: "underline" },
  groups: { gap: 4 },
  group: { borderRadius: RADIUS.xl },
  groupHead: {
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
  groupBody: { gap: 2, paddingHorizontal: 6, paddingBottom: 6 },
  groupActions: { flexDirection: "row", justifyContent: "flex-end", gap: 4 },
  modelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  }
})
