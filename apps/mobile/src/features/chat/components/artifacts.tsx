import { useState } from "react"
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native"
import * as Clipboard from "expo-clipboard"
import {
  AppWindowIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  GlobeIcon,
  XIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { FONTS, RADIUS, useTheme } from "@/theme"
import { type Artifact, artifactPage } from "../libs/artifacts"
import { ArtifactFrame } from "./artifact-frame"

// Qué es, en la tarjeta y en el panel (los mismos textos de la web).
const ARTIFACT_KINDS = {
  html: { label: "Código · HTML", Icon: AppWindowIcon, Sheet: GlobeIcon },
  markdown: { label: "Documento · MD", Icon: FileTextIcon, Sheet: FileTextIcon }
}

const TAB_LABELS = {
  html: { preview: "Vista previa", code: "Código" },
  markdown: { preview: "Documento", code: "Markdown" }
}

/** El artefacto dentro del mensaje: su ícono, el título y qué es. Tocarlo lo abre. */
export function ArtifactCard({
  artifact,
  active,
  onOpen
}: {
  artifact: Artifact
  active: boolean
  onOpen: () => void
}) {
  const { colors } = useTheme()
  const { label, Sheet } = ARTIFACT_KINDS[artifact.type]

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${artifact.title}`}
      onPress={onOpen}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: active || pressed ? colors.muted : colors.sidebar
        }
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: colors.background }]}>
        {artifact.complete ? (
          <Icon
            icon={Sheet}
            size={14}
          />
        ) : (
          <ActivityIndicator
            size="small"
            color={colors.mutedForeground}
          />
        )}
      </View>
      <View style={styles.cardTexts}>
        <Text
          variant="label"
          numberOfLines={1}
        >
          {artifact.title}
        </Text>
        <Text
          variant="xs"
          tone="muted"
        >
          {artifact.complete ? label : creatingLabel(artifact.content)}
        </Text>
      </View>
    </Pressable>
  )
}

// "Creando…" y, en cuanto llega código, cuántas líneas lleva.
function creatingLabel(content: string) {
  const lines = content.trim() ? content.split("\n").length : 0
  return lines > 0 ? `Creando… · ${lines} líneas` : "Creando…"
}

/**
 * El artefacto abierto. Mientras la IA lo escribe se ve el código; al
 * terminar, la vista previa funcionando. `docked`: a la derecha del chat
 * (pantallas anchas); si no, a pantalla completa.
 */
export function ArtifactPanel({
  artifact,
  docked,
  onClose
}: {
  artifact: Artifact
  docked: boolean
  onClose: () => void
}) {
  const panel = (
    <ArtifactBody
      artifact={artifact}
      onClose={onClose}
    />
  )
  if (docked) return panel

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onClose}
    >
      {panel}
    </Modal>
  )
}

function ArtifactBody({
  artifact,
  onClose
}: {
  artifact: Artifact
  onClose: () => void
}) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const [tab, setTab] = useState<"preview" | "code">("preview")
  const [copied, setCopied] = useState(false)
  const writing = !artifact.complete
  const shown = writing ? "code" : tab
  const lines = artifact.content ? artifact.content.split("\n").length : 0
  const { Icon: KindIcon } = ARTIFACT_KINDS[artifact.type]
  const labels = TAB_LABELS[artifact.type]

  async function copy() {
    await Clipboard.setStringAsync(artifact.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <View
      accessibilityLabel={artifact.title}
      style={[
        styles.panel,
        {
          backgroundColor: colors.sidebar,
          paddingTop: insets.top,
          paddingBottom: insets.bottom
        }
      ]}
    >
      <View style={styles.header}>
        <Icon
          icon={KindIcon}
          color="mutedForeground"
        />
        <Text
          numberOfLines={1}
          style={[styles.title, { fontFamily: FONTS.semibold }]}
        >
          {artifact.title}
        </Text>
        {writing && lines > 0 && (
          <Text
            variant="xs"
            tone="muted"
          >
            Escribiendo · {lines} líneas
          </Text>
        )}

        <View
          accessibilityRole="tablist"
          style={[styles.tabs, { backgroundColor: colors.background }]}
        >
          {(["preview", "code"] as const).map((value) => {
            const selected = shown === value
            const disabled = value === "preview" && writing
            return (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => setTab(value)}
                style={[
                  styles.tab,
                  selected && { backgroundColor: colors.muted },
                  disabled && { opacity: 0.4 }
                ]}
              >
                <Text
                  variant="caption"
                  tone={selected ? "default" : "muted"}
                >
                  {labels[value]}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copied ? "Copiado" : "Copiar"}
          onPress={copy}
          style={styles.iconButton}
        >
          <Icon
            icon={copied ? CheckIcon : CopyIcon}
            color="mutedForeground"
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={onClose}
          style={styles.iconButton}
        >
          <Icon
            icon={XIcon}
            color="mutedForeground"
          />
        </Pressable>
      </View>

      <View style={[styles.body, { backgroundColor: colors.background }]}>
        {shown === "preview" ? (
          <ArtifactFrame
            html={artifactPage(artifact)}
            scripts={artifact.type === "html"}
            title={artifact.title}
          />
        ) : (
          <ScrollView contentContainerStyle={styles.code}>
            <ScrollView horizontal>
              <Text
                variant="code"
                selectable
              >
                {artifact.content}
              </Text>
            </ScrollView>
          </ScrollView>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: 10
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  cardTexts: { flex: 1, minWidth: 0 },
  panel: { flex: 1 },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12
  },
  title: { flex: 1, minWidth: 0, fontSize: 14 },
  tabs: { flexDirection: "row", borderRadius: RADIUS.lg, padding: 2 },
  tab: { borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 4 },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  body: { flex: 1, overflow: "hidden" },
  code: { padding: 16 }
})
