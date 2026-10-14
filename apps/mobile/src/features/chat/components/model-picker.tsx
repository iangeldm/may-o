import { type ReactNode, useMemo, useState } from "react"
import {
  Pressable,
  SectionList,
  StyleSheet,
  TextInput,
  View
} from "react-native"
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react-native"
import { EffortMeter, ModelMark } from "@/components/models"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { EFFORTS, type Effort } from "@/libs/ai/efforts"
import { DEFAULT_MODEL, type ModelInfo, modelTraits } from "@/libs/ai/models"
import { PROVIDERS, findProvider } from "@/libs/ai/providers"
import { haptic } from "@/libs/haptics"
import { IS_PHONE_OS, RADIUS, TOUCH, sans, useTheme } from "@/theme"
import type { ModelChoice } from "../types"

// Orden de los grupos: recomendado, OpenRouter gratis, de pago y el catálogo.
const GROUP_ORDER = [
  "Recomendado",
  "OpenRouter · Gratis",
  "OpenRouter · De pago",
  ...PROVIDERS.map((provider) => provider.name)
]

function groupOf(model: ModelInfo): string {
  if (model.id === DEFAULT_MODEL.id) return "Recomendado"
  if (model.source === "openrouter") {
    return model.free ? "OpenRouter · Gratis" : "OpenRouter · De pago"
  }
  return findProvider(model.source)?.name ?? model.source
}

/**
 * Botón del modelo elegido; abre el buscador agrupado por servicio. Si el
 * modelo razona, arriba se elige cuánto (y el botón lo muestra con barras).
 */
export function ModelPicker({ choice }: { choice: ModelChoice }) {
  const { colors } = useTheme()
  const { model, effort } = choice
  const [open, setOpen] = useState(false)

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Modelo: ${model.name}. Cambiar modelo`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          (pressed || open) && { backgroundColor: colors.muted }
        ]}
      >
        <ModelMark
          modelId={model.id}
          provider={model.provider}
        />
        <Text
          numberOfLines={1}
          style={styles.triggerName}
        >
          {model.name}
        </Text>
        {model.reasoning && (
          <EffortMeter
            level={effortLevel(effort)}
            color={colors.mutedForeground}
          />
        )}
        <Icon
          icon={ChevronDownIcon}
          size={14}
          color="mutedForeground"
        />
      </Pressable>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Elegir modelo"
        maxWidth={448}
        tall
        bare
      >
        <ModelList
          models={choice.models}
          failedProviders={choice.failedProviders}
          isSelected={(id) => id === choice.model.id}
          header={
            choice.model.reasoning && (
              <EffortChoice
                model={choice.model}
                effort={choice.effort}
                onChange={choice.onEffortChange}
              />
            )
          }
          onPick={(id) => {
            haptic("select")
            choice.onModelChange(id)
            setOpen(false)
          }}
        />
      </Dialog>
    </>
  )
}

/**
 * Buscador de modelos agrupados por servicio (web: model-list.tsx). Lo usan
 * el selector del chat y la batalla (que marca varios).
 */
export function ModelList({
  models,
  failedProviders,
  isSelected,
  onPick,
  header
}: {
  models: ModelInfo[]
  failedProviders: string[]
  isSelected: (id: string) => boolean
  onPick: (id: string) => void
  /** Arriba de la búsqueda (el esfuerzo de razonamiento en el chat). */
  header?: ReactNode
}) {
  const { colors } = useTheme()
  const [query, setQuery] = useState("")

  const sections = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
    const groups = new Map<string, ModelInfo[]>()
    for (const item of models) {
      const group = groupOf(item)
      const haystack =
        `${item.name} ${item.provider} ${group} ${item.id}`.toLowerCase()
      if (!words.every((word) => haystack.includes(word))) continue
      groups.set(group, [...(groups.get(group) ?? []), item])
    }
    return [...groups.entries()]
      .sort(([a], [b]) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b))
      .map(([title, data]) => ({ title, data }))
  }, [models, query])

  const failedNames = failedProviders.map((id) => findProvider(id)?.name ?? id)

  return (
    <View style={styles.list}>
      {header}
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
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.searchInput, { color: colors.foreground }]}
        />
      </View>

      <SectionList
        style={styles.flex}
        contentContainerStyle={styles.sections}
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={
          <Text
            variant="small"
            tone="muted"
            style={styles.empty}
          >
            Ningún modelo coincide.
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <Text
            variant="caption"
            tone="muted"
            style={styles.groupTitle}
          >
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => {
          const selected = isSelected(item.id)
          const note =
            item.id === DEFAULT_MODEL.id
              ? "OpenRouter elige uno gratuito"
              : item.provider
          const traits = [note, ...modelTraits(item)].filter(Boolean)
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onPick(item.id)}
              style={({ pressed }) => [
                styles.item,
                (pressed || selected) && { backgroundColor: colors.muted }
              ]}
            >
              <ModelMark
                modelId={item.id}
                provider={item.provider}
                size={28}
              />
              <View style={styles.itemTexts}>
                <Text
                  variant="label"
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                <Text
                  variant="xs"
                  tone="muted"
                  numberOfLines={1}
                >
                  {traits.join(" · ")}
                </Text>
              </View>
              {selected && <Icon icon={CheckIcon} />}
            </Pressable>
          )
        }}
      />

      <Text
        variant="xs"
        tone={failedNames.length > 0 ? "warning" : "muted"}
        style={[styles.footer, { backgroundColor: colors.sidebar }]}
      >
        {failedNames.length > 0
          ? `No pudimos cargar ${failedNames.join(", ")}: revisa la clave en Configuración → Proveedores.`
          : `${models.length} modelos disponibles · conecta más en Configuración → Proveedores`}
      </Text>
    </View>
  )
}

/** Cuánto razona el modelo elegido: Bajo, Medio o Alto, con su pista. */
function EffortChoice({
  model,
  effort,
  onChange
}: {
  model: ModelInfo
  effort: Effort
  onChange: (effort: Effort) => void
}) {
  const { colors } = useTheme()
  const current = EFFORTS.find((item) => item.value === effort) ?? EFFORTS[1]

  return (
    <View style={[styles.effort, { backgroundColor: colors.sidebar }]}>
      <View style={styles.effortRow}>
        <Text
          variant="caption"
          tone="muted"
          numberOfLines={1}
          style={styles.flex}
        >
          Razonamiento de {model.name}
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Esfuerzo de razonamiento"
          style={[styles.segments, { backgroundColor: colors.background }]}
        >
          {EFFORTS.map((item, index) => {
            const active = item.value === current.value
            return (
              <Pressable
                key={item.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => onChange(item.value)}
                style={[
                  styles.segment,
                  active && { backgroundColor: colors.muted }
                ]}
              >
                <EffortMeter
                  level={index + 1}
                  color={active ? colors.foreground : colors.mutedForeground}
                />
                <Text
                  variant="caption"
                  tone={active ? "default" : "muted"}
                >
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>
      <Text
        variant="xs"
        tone="muted"
      >
        {current.hint}
      </Text>
    </View>
  )
}

function effortLevel(effort: Effort): number {
  return EFFORTS.findIndex((item) => item.value === effort) + 1 || 2
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: IS_PHONE_OS ? 40 : 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingLeft: 6,
    paddingRight: 8,
    flexShrink: 1
  },
  triggerName: {
    fontFamily: sans(600),
    fontSize: IS_PHONE_OS ? 15 : 14,
    lineHeight: 20,
    maxWidth: 160,
    flexShrink: 1
  },
  list: { flex: 1, marginTop: 4 },
  flex: { flex: 1 },
  search: {
    minHeight: TOUCH + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth
  },
  searchInput: {
    flex: 1,
    minHeight: TOUCH,
    fontFamily: sans(400),
    fontSize: IS_PHONE_OS ? 17 : 14
  },
  sections: { padding: 8 },
  empty: { textAlign: "center", paddingVertical: 24 },
  groupTitle: { paddingHorizontal: 8, paddingTop: 10, paddingBottom: 6 },
  item: {
    minHeight: TOUCH + 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 8,
    paddingVertical: 8
  },
  itemTexts: { flex: 1, minWidth: 0 },
  footer: { paddingHorizontal: 16, paddingVertical: 10 },
  effort: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  effortRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  segments: { flexDirection: "row", borderRadius: RADIUS.lg, padding: 2 },
  segment: {
    minHeight: IS_PHONE_OS ? 36 : undefined,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.md,
    paddingHorizontal: 10,
    paddingVertical: 4
  }
})
