import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href, router, useLocalSearchParams } from "expo-router"
import {
  BrainIcon,
  FileTextIcon,
  FolderIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  PlusIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Field, FormMessage } from "@/components/form"
import { PageBar } from "@/components/page-bar"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { formatRelativeDate } from "@/libs/format"
import { LAYOUT, RADIUS, TYPE, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import { createProject, getProjects } from "../api/projects"
import type { ProjectSummary } from "../types"

/** /projects: la grilla de proyectos y el cuadro para crear uno (`?new=1` lo abre). */
export function ProjectsScreen() {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const params = useLocalSearchParams<{ new?: string }>()
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [creating, setCreating] = useState(params.new === "1")
  const wide = width >= LAYOUT.md
  const columns = width >= LAYOUT.lg + 288 ? 3 : width >= 640 ? 2 : 1

  useEffect(() => {
    let cancelled = false
    getProjects().then((list) => {
      if (!cancelled) setProjects(list)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title="Proyectos"
        onOpenSidebar={shell.openSidebar}
      />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: wide ? 24 : 16, paddingTop: wide ? 32 : 16 }
        ]}
      >
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={wide ? TYPE.displayWide : TYPE.display}>
              Proyectos
            </Text>
            <Text
              tone="muted"
              style={styles.subtitle}
            >
              Conversaciones con las mismas instrucciones, documentos y memoria.
            </Text>
          </View>
          {projects && projects.length > 0 && (
            <Button
              size="lg"
              onPress={() => setCreating(true)}
              style={styles.newButton}
            >
              <Icon
                icon={PlusIcon}
                color="background"
              />
              <Text
                variant="label"
                tone="inverse"
              >
                Nuevo proyecto
              </Text>
            </Button>
          )}
        </View>

        {projects === null ? (
          <ActivityIndicator color={colors.mutedForeground} />
        ) : projects.length === 0 ? (
          <ProjectsEmpty onCreate={() => setCreating(true)} />
        ) : (
          <View
            style={[
              styles.grid,
              { backgroundColor: colors.sidebar, padding: wide ? 16 : 12 }
            ]}
          >
            {projects.map((project) => (
              <View
                key={project.id}
                style={{ width: `${100 / columns}%`, padding: 6 }}
              >
                <ProjectCard project={project} />
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {creating && (
        <NewProjectDialog
          onClose={() => setCreating(false)}
          onCreated={async (id) => {
            setCreating(false)
            await shell.reloadLists()
            router.push(`${SITE.routes.projects}/${id}` as Href)
          }}
        />
      )}
    </View>
  )
}

/** Tarjeta de un proyecto: nombre, descripción y cuántos chats y documentos tiene. */
function ProjectCard({ project }: { project: ProjectSummary }) {
  const { colors } = useTheme()

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() =>
        router.push(`${SITE.routes.projects}/${project.id}` as Href)
      }
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.background, opacity: pressed ? 0.85 : 1 }
      ]}
    >
      <View style={[styles.cardIcon, { backgroundColor: colors.muted }]}>
        <Icon
          icon={FolderIcon}
          color="mutedForeground"
        />
      </View>
      <Text
        variant="dialogTitle"
        numberOfLines={1}
        style={styles.cardTitle}
      >
        {project.name}
      </Text>
      <Text
        variant="small"
        tone="muted"
        numberOfLines={2}
        style={styles.cardText}
      >
        {project.description || "Sin descripción"}
      </Text>
      <View style={styles.cardFooter}>
        <View style={styles.count}>
          <Icon
            icon={MessageSquareIcon}
            size={14}
            color="mutedForeground"
          />
          <Text
            variant="xs"
            tone="muted"
          >
            {project.chatCount}
          </Text>
        </View>
        <View style={styles.count}>
          <Icon
            icon={FileTextIcon}
            size={14}
            color="mutedForeground"
          />
          <Text
            variant="xs"
            tone="muted"
          >
            {project.fileCount}
          </Text>
        </View>
        <Text
          variant="xs"
          tone="muted"
          style={styles.date}
        >
          {formatRelativeDate(project.updatedAt)}
        </Text>
      </View>
    </Pressable>
  )
}

const FEATURES = [
  {
    icon: MessagesSquareIcon,
    title: "Conversaciones juntas",
    text: "Cada chat del proyecto sabe de los demás."
  },
  {
    icon: FileTextIcon,
    title: "Tus documentos",
    text: "Sube PDF o texto y la IA los consulta y los cita."
  },
  {
    icon: BrainIcon,
    title: "Memoria propia",
    text: `${SITE.brand.name} recuerda decisiones y datos del proyecto.`
  }
]

/** Estado vacío: qué es un proyecto y el botón para crear el primero. */
function ProjectsEmpty({ onCreate }: { onCreate: () => void }) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()

  return (
    <View style={[styles.empty, { backgroundColor: colors.sidebar }]}>
      <Text
        style={[
          TYPE.dialogTitle,
          styles.center,
          { fontSize: 24, lineHeight: 30 }
        ]}
      >
        Tu primer proyecto
      </Text>
      <Text
        variant="small"
        tone="muted"
        style={[styles.center, styles.emptyText]}
      >
        Un espacio para un tema que dura: una tesis, un cliente, un curso. Lo
        que hables dentro queda conectado.
      </Text>
      <View
        style={[
          styles.features,
          { flexDirection: width >= 640 ? "row" : "column" }
        ]}
      >
        {FEATURES.map(({ icon, title, text }) => (
          <View
            key={title}
            style={[styles.feature, { backgroundColor: colors.background }]}
          >
            <Icon
              icon={icon}
              color="mutedForeground"
            />
            <Text
              variant="label"
              style={styles.featureTitle}
            >
              {title}
            </Text>
            <Text
              variant="small"
              tone="muted"
            >
              {text}
            </Text>
          </View>
        ))}
      </View>
      <Button
        size="lg"
        onPress={onCreate}
        style={styles.newButton}
      >
        <Icon
          icon={PlusIcon}
          color="background"
        />
        <Text
          variant="label"
          tone="inverse"
        >
          Crear proyecto
        </Text>
      </Button>
    </View>
  )
}

/** Cuadro para crear un proyecto: nombre y descripción. Al crearlo abre su página. */
function NewProjectDialog({
  onClose,
  onCreated
}: {
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function create() {
    setBusy(true)
    const next = await createProject({ name, description })
    setBusy(false)
    setResult(next)
    if (next.id) onCreated(next.id)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Nuevo proyecto"
      description="Agrupa conversaciones que comparten instrucciones, documentos y memoria."
    >
      <Field
        label="Nombre"
        value={name}
        onChangeText={setName}
        placeholder="Ej: Tesis de grado"
        maxLength={SITE.limits.projects.nameLength}
        autoFocus
      />
      <Field
        label="Descripción (opcional)"
        value={description}
        onChangeText={setDescription}
        placeholder="¿De qué trata?"
        maxLength={SITE.limits.projects.descriptionLength}
      />
      <FormMessage result={result} />
      <Button
        loading={busy}
        onPress={create}
        style={styles.end}
      >
        Crear proyecto
      </Button>
    </Dialog>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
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
  subtitle: { marginTop: 8, maxWidth: 576 },
  newButton: { height: 40, paddingHorizontal: 16 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: RADIUS.frame
  },
  card: { minHeight: 160, borderRadius: RADIUS["2xl"], padding: 20 },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  cardTitle: { marginTop: 16 },
  cardText: { marginTop: 4 },
  cardFooter: {
    marginTop: "auto",
    paddingTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 16
  },
  count: { flexDirection: "row", alignItems: "center", gap: 6 },
  date: { marginLeft: "auto" },
  empty: {
    alignItems: "center",
    borderRadius: RADIUS.frame,
    paddingHorizontal: 24,
    paddingVertical: 56
  },
  center: { textAlign: "center" },
  emptyText: { marginTop: 8, maxWidth: 448 },
  features: { marginTop: 32, gap: 12, width: "100%", maxWidth: 768 },
  feature: { flex: 1, borderRadius: RADIUS["2xl"], padding: 16 },
  featureTitle: { marginTop: 12, marginBottom: 4 },
  end: { alignSelf: "flex-end" }
})
