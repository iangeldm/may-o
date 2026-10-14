import { useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import {
  ChevronRightIcon,
  PlusIcon,
  SquareIcon,
  SwordsIcon,
  XIcon
} from "lucide-react-native"
import { ModelMark } from "@/components/models"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { ModelList } from "@/features/chat/components/model-picker"
import { type ModelInfo, findModel } from "@/libs/ai/models"
import { RADIUS, alpha, sans, useTheme } from "@/theme"
import { DEFAULT_INSTRUCTIONS } from "../libs/instructions"

/*
 * El panel de control de la batalla (web: models-panel.tsx y
 * prompt-panel.tsx): quién pelea y el reto.
 */

interface ModelsPanelProps {
  models: ModelInfo[]
  failedProviders: string[]
  selected: string[]
  onToggleModel: (modelId: string) => void
  instructions: string
  onInstructionsChange: (value: string) => void
  busy: boolean
}

/** Quién pelea: los modelos elegidos, el buscador y las instrucciones. */
export function ModelsPanel({
  models,
  failedProviders,
  selected,
  onToggleModel,
  instructions,
  onInstructionsChange,
  busy
}: ModelsPanelProps) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const full = selected.length >= SITE.limits.battle.maxModels

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <View>
        <View style={styles.headRow}>
          <Text style={styles.title}>Modelos</Text>
          <Text
            variant="xs"
            tone="muted"
          >
            <Text style={styles.count}>{selected.length}</Text>/
            {SITE.limits.battle.maxModels} elegidos
          </Text>
        </View>
        <Text
          variant="xs"
          tone="muted"
        >
          Elige dos o más para compararlos.
        </Text>
      </View>

      <View style={styles.chips}>
        {selected.map((id) => {
          const model = findModel(models, id)
          return (
            <View
              key={id}
              style={[styles.chip, { backgroundColor: colors.sidebar }]}
            >
              <ModelMark
                modelId={model.id}
                provider={model.provider}
              />
              <Text
                variant="label"
                numberOfLines={1}
                style={styles.chipName}
              >
                {model.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${model.name}`}
                disabled={busy}
                onPress={() => onToggleModel(id)}
                style={[styles.chipRemove, busy && styles.disabled]}
              >
                <Icon
                  icon={XIcon}
                  size={14}
                  color="mutedForeground"
                />
              </Pressable>
            </View>
          )
        })}
        <Pressable
          accessibilityRole="button"
          disabled={busy || full}
          onPress={() => setOpen(true)}
          style={({ pressed }) => [
            styles.add,
            pressed && { backgroundColor: colors.sidebar },
            (busy || full) && styles.disabled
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
            Añadir modelo
          </Text>
        </Pressable>
      </View>

      <AdvancedInstructions
        value={instructions}
        onChange={onInstructionsChange}
        disabled={busy}
      />

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Modelos de la batalla"
        tall
        bare
      >
        <ModelList
          models={models}
          failedProviders={failedProviders}
          isSelected={(id) => selected.includes(id)}
          onPick={onToggleModel}
        />
      </Dialog>
    </View>
  )
}

/** El prompt de competencia, plegado: se edita y se restablece. */
function AdvancedInstructions({
  value,
  onChange,
  disabled
}: {
  value: string
  onChange: (value: string) => void
  disabled: boolean
}) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const edited = value !== DEFAULT_INSTRUCTIONS

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.advanced}
      >
        <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
          <Icon
            icon={ChevronRightIcon}
            color="mutedForeground"
          />
        </View>
        <Text
          variant="label"
          tone="muted"
          style={styles.flex}
        >
          Instrucciones avanzadas
        </Text>
        {edited && <Text variant="xs">Editadas</Text>}
      </Pressable>
      {open && (
        <View style={styles.advancedBody}>
          <TextInput
            accessibilityLabel="Instrucciones avanzadas"
            value={value}
            onChangeText={onChange}
            editable={!disabled}
            multiline
            maxLength={SITE.limits.battle.instructionsMaxLength}
            style={[
              styles.textarea,
              {
                backgroundColor: colors.sidebar,
                color: colors.foreground,
                opacity: disabled ? 0.6 : 1
              }
            ]}
          />
          <View style={styles.headRow}>
            <Text
              variant="xs"
              tone="muted"
              style={styles.flex}
            >
              Con Página web se suman las reglas del documento HTML.
            </Text>
            {edited && (
              <Text
                variant="caption"
                style={styles.underline}
                onPress={
                  disabled ? undefined : () => onChange(DEFAULT_INSTRUCTIONS)
                }
              >
                Restablecer
              </Text>
            )}
          </View>
        </View>
      )}
    </View>
  )
}

const SUGGESTIONS = [
  "Haz una landing de una cafetería con menú y contacto",
  "Una calculadora con historial de operaciones",
  "Explica la recursión con un ejemplo en JavaScript",
  "Un reloj analógico animado con SVG"
]

/** El reto: el mismo texto para todos, "Página web" y Pelear / Detener. */
export function PromptPanel({
  webMode,
  onWebModeChange,
  canStart,
  busy,
  onStart,
  onStop
}: {
  webMode: boolean
  onWebModeChange: (webMode: boolean) => void
  canStart: boolean
  busy: boolean
  onStart: (prompt: string) => void
  onStop: () => void
}) {
  const { colors } = useTheme()
  const [prompt, setPrompt] = useState("")
  const ready = canStart && prompt.trim() !== ""

  function submit() {
    if (busy) return onStop()
    if (ready) onStart(prompt.trim())
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <Text style={styles.title}>Reto</Text>

      <TextInput
        accessibilityLabel="Reto de la batalla"
        value={prompt}
        onChangeText={setPrompt}
        multiline
        placeholder="Escribe el mismo reto para todos: una pregunta, un código, una página web…"
        placeholderTextColor={colors.mutedForeground}
        maxLength={SITE.limits.battle.promptMaxLength}
        style={[
          styles.prompt,
          { backgroundColor: colors.sidebar, color: colors.foreground }
        ]}
      />

      {!prompt && (
        <View style={styles.ideas}>
          <Text
            variant="caption"
            tone="muted"
          >
            Ideas:
          </Text>
          {SUGGESTIONS.map((suggestion) => (
            <Text
              key={suggestion}
              variant="xs"
              tone="muted"
              style={styles.underline}
              onPress={() => setPrompt(suggestion)}
            >
              {suggestion}
            </Text>
          ))}
        </View>
      )}

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: webMode, disabled: busy }}
          disabled={busy}
          onPress={() => onWebModeChange(!webMode)}
          style={styles.webMode}
        >
          <Switch on={webMode} />
          <View style={styles.flex}>
            <Text variant="label">Página web</Text>
            <Text
              variant="xs"
              tone="muted"
            >
              Cada modelo entrega una página para la vista previa.
            </Text>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={!busy && !ready}
          onPress={submit}
          style={({ pressed }) => [
            styles.fight,
            {
              backgroundColor: colors.foreground,
              opacity: !busy && !ready ? 0.25 : pressed ? 0.85 : 1
            }
          ]}
        >
          <Icon
            icon={busy ? SquareIcon : SwordsIcon}
            size={busy ? 14 : 16}
            color="background"
          />
          <Text style={[styles.fightText, { color: colors.background }]}>
            {busy ? "Detener" : "Pelear"}
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

/** Aviso cuando no hay ningún proveedor conectado: sin él no hay modelos. */
export function KeyNotice({ onConnect }: { onConnect: () => void }) {
  const { colors } = useTheme()
  return (
    <View style={[styles.notice, { backgroundColor: alpha(colors.info, 0.1) }]}>
      <Text
        variant="label"
        tone="info"
        style={styles.flex}
      >
        Para elegir modelos conecta un proveedor. OpenRouter tiene modelos
        gratis.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onConnect}
        style={[styles.noticeButton, { backgroundColor: colors.foreground }]}
      >
        <Text
          variant="label"
          tone="inverse"
        >
          Conectar proveedor
        </Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  disabled: { opacity: 0.4 },
  underline: { textDecorationLine: "underline" },
  card: { gap: 16, borderRadius: RADIUS["2xl"], padding: 16 },
  headRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 12
  },
  title: { fontFamily: sans(600), fontSize: 14, lineHeight: 20 },
  count: { fontFamily: sans(600) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.xl,
    paddingLeft: 8,
    paddingRight: 4
  },
  chipName: { maxWidth: 144 },
  chipRemove: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  },
  add: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 12
  },
  advanced: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4
  },
  advancedBody: { gap: 8, paddingTop: 8 },
  textarea: {
    minHeight: 144,
    borderRadius: RADIUS.xl,
    padding: 12,
    fontFamily: sans(400),
    fontSize: 14,
    lineHeight: 22,
    textAlignVertical: "top"
  },
  prompt: {
    minHeight: 128,
    borderRadius: RADIUS.xl,
    padding: 12,
    fontFamily: sans(400),
    fontSize: 16,
    lineHeight: 26,
    textAlignVertical: "top"
  },
  ideas: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 4 },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  webMode: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexShrink: 1,
    minWidth: 200
  },
  fight: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.full,
    paddingHorizontal: 20
  },
  fightText: { fontFamily: sans(600), fontSize: 14 },
  notice: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingVertical: 12
  },
  noticeButton: {
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 6
  }
})
