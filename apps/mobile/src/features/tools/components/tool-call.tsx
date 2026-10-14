import { useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native"
import {
  type DynamicToolUIPart,
  type ToolUIPart,
  getToolOrDynamicToolName
} from "ai"
import {
  BookOpenIcon,
  BrainIcon,
  ClockIcon,
  GlobeIcon,
  type LucideIcon,
  PlugIcon,
  SearchIcon,
  ShieldQuestionIcon
} from "lucide-react-native"
import { DialogButton } from "@/components/dialogs"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { RADIUS, useTheme } from "@/theme"
import { allowTool } from "../api/tools"
import { isConnectorTool, toolLabel } from "../libs/tool-names"

/*
 * Port de may-o/src/features/tools/components/tool-call.tsx: cada llamada a
 * una herramienta contada como la contaría una persona.
 */

type ToolPart = ToolUIPart | DynamicToolUIPart

export interface ToolCallInfo {
  Icon: LucideIcon
  /** Lo que hizo, en pasado: "Cargó la skill «Corregir»". */
  label: string
  /** Lo que está haciendo: "Cargando la skill «Corregir»…". */
  runningLabel: string
  status: "running" | "done" | "failed" | "denied"
}

export function describeToolCall(part: ToolPart): ToolCallInfo {
  const name = getToolOrDynamicToolName(part)
  const input = (part.input ?? {}) as Record<string, unknown>
  const text = (key: string) =>
    typeof input[key] === "string" ? (input[key] as string).trim() : ""
  const status = callStatus(part)

  switch (name) {
    case "load_skill": {
      const skill = text("name") ? `la skill «${text("name")}»` : "una skill"
      return {
        Icon: BookOpenIcon,
        label: `Cargó ${skill}`,
        runningLabel: `Cargando ${skill}…`,
        status
      }
    }
    case "read_url": {
      const page = hostOf(text("url")) || "una página"
      return {
        Icon: GlobeIcon,
        label: `Leyó ${page}`,
        runningLabel: `Leyendo ${page}…`,
        status
      }
    }
    case "search_documents": {
      const query = text("query") ? ` «${text("query")}»` : ""
      return {
        Icon: SearchIcon,
        label: `Buscó${query} en los documentos`,
        runningLabel: `Buscando${query} en los documentos…`,
        status
      }
    }
    case "remember":
      return {
        Icon: BrainIcon,
        label: "Guardó un dato en la memoria",
        runningLabel: "Guardando en la memoria…",
        status
      }
    case "current_datetime":
      return {
        Icon: ClockIcon,
        label: "Consultó la fecha y la hora",
        runningLabel: "Consultando la fecha y la hora…",
        status
      }
    default: {
      const tool = toolLabel(name)
      return {
        Icon: PlugIcon,
        label: `Usó ${tool}`,
        runningLabel: `Usando ${tool}…`,
        status
      }
    }
  }
}

/**
 * El paso de una herramienta dentro del hilo: qué hizo y, si falló, por qué.
 * Solo las de conectores (MCP) tienen detalles: lo que envió y lo que recibió.
 */
export function ToolStep({ part }: { part: ToolPart }) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const info = describeToolCall(part)
  const name = getToolOrDynamicToolName(part)
  const isConnector = isConnectorTool(name)
  const fact =
    name === "remember" ? (part.input as { fact?: string })?.fact : ""
  const running = info.status === "running"

  return (
    <View style={styles.step}>
      <View style={styles.stepHead}>
        <Text
          variant="small"
          tone={running ? "default" : "muted"}
          style={styles.shrink}
        >
          {running ? info.runningLabel : info.label}
        </Text>
        {running && (
          <ActivityIndicator
            size="small"
            color={colors.mutedForeground}
          />
        )}
        {isConnector && !running && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            onPress={() => setOpen(!open)}
          >
            <Text
              variant="caption"
              tone="muted"
            >
              {open ? "Ocultar detalles" : "Ver detalles"}
            </Text>
          </Pressable>
        )}
      </View>

      {fact ? (
        <Text
          variant="xs"
          tone="muted"
        >
          «{fact}»
        </Text>
      ) : null}
      {info.status === "denied" && (
        <Text
          variant="xs"
          tone="muted"
        >
          No la permitiste.
        </Text>
      )}
      {part.state === "output-error" && (
        <Text
          variant="xs"
          tone="destructive"
        >
          {part.errorText}
        </Text>
      )}

      {open && (
        <View style={[styles.details, { backgroundColor: colors.sidebar }]}>
          <Fields
            title="Envió"
            value={part.input}
          />
          {part.state === "output-available" && (
            <Fields
              title="Recibió"
              value={part.output}
            />
          )}
        </View>
      )}
    </View>
  )
}

/** Si pide permiso: "No", "Sí, siempre" (se recuerda) y "Sí". */
export function ToolCall({
  part,
  onApproval
}: {
  part: ToolPart
  onApproval?: (approvalId: string, approved: boolean) => void
}) {
  const { colors } = useTheme()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  if (part.state !== "approval-requested") return null

  const name = getToolOrDynamicToolName(part)
  const approvalId = part.approval.id

  async function allowAlways() {
    setSaving(true)
    const result = await allowTool(name)
    setSaving(false)
    if (result.error) return setError(result.error)
    onApproval?.(approvalId, true)
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.sidebar }]}>
      <View style={styles.cardHead}>
        <View style={styles.cardIcon}>
          <Icon icon={ShieldQuestionIcon} />
        </View>
        <View style={styles.shrink}>
          <Text variant="label">¿Permites que use {toolLabel(name)}?</Text>
          <Text
            variant="xs"
            tone="muted"
            style={styles.cardHint}
          >
            Puede cambiar cosas fuera del chat. Esto es lo que va a enviar:
          </Text>
        </View>
      </View>
      <Fields value={part.input} />
      {error ? (
        <Text
          variant="xs"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <DialogButton
          disabled={saving}
          onPress={() => onApproval?.(approvalId, false)}
        >
          No
        </DialogButton>
        <DialogButton
          disabled={saving}
          onPress={allowAlways}
        >
          Sí, siempre
        </DialogButton>
        <DialogButton
          tone="primary"
          disabled={saving}
          onPress={() => onApproval?.(approvalId, true)}
        >
          Sí
        </DialogButton>
      </View>
    </View>
  )
}

/** Los datos de una herramienta como campos que se leen, no como JSON. */
function Fields({ title, value }: { title?: string; value: unknown }) {
  const entries: [string, unknown][] =
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.entries(value)
      : value === undefined
        ? []
        : [["", value]]
  if (entries.length === 0) return null

  return (
    <View style={styles.fields}>
      {title && (
        <Text
          variant="caption"
          tone="muted"
        >
          {title}
        </Text>
      )}
      <ScrollView
        style={styles.fieldList}
        nestedScrollEnabled
      >
        {entries.map(([key, item]) => (
          <View
            key={key}
            style={styles.field}
          >
            {key ? (
              <Text
                variant="xs"
                tone="muted"
                numberOfLines={1}
                style={styles.fieldKey}
              >
                {key}
              </Text>
            ) : null}
            <Text
              variant="xs"
              selectable
              style={styles.shrink}
            >
              {typeof item === "string" ? item : JSON.stringify(item)}
            </Text>
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

function callStatus(part: ToolPart): ToolCallInfo["status"] {
  if (part.state === "output-available") return "done"
  if (part.state === "output-error") return "failed"
  if (part.state === "output-denied") return "denied"
  if (part.state === "approval-responded" && !part.approval.approved) {
    return "denied"
  }
  return "running"
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return ""
  }
}

const styles = StyleSheet.create({
  shrink: { flex: 1, minWidth: 0 },
  step: { gap: 4 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  details: { marginTop: 4, gap: 12, borderRadius: RADIUS.lg, padding: 12 },
  card: { gap: 12, borderRadius: RADIUS.xl, padding: 16 },
  cardHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  cardIcon: { marginTop: 2 },
  cardHint: { marginTop: 2 },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 8
  },
  fields: { gap: 6 },
  fieldList: { maxHeight: 224 },
  field: { flexDirection: "row", gap: 12, marginBottom: 6 },
  fieldKey: { width: 96 }
})
