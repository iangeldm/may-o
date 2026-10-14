import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import type { FileUIPart } from "ai"
import { type Href, router } from "expo-router"
import {
  EllipsisIcon,
  MessageSquareIcon,
  PencilIcon,
  Trash2Icon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { ConfirmDialog } from "@/components/dialogs"
import { Field, FormMessage } from "@/components/form"
import { PageBar } from "@/components/page-bar"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { ChatForm } from "@/features/chat/components/chat-form"
import { savePendingStart } from "@/features/chat/libs/pending-start"
import { useShell } from "@/features/shell"
import { getProjectSkills, getSkills } from "@/features/skills/api/skills"
import type { Skill } from "@/features/skills/types"
import type { Effort } from "@/libs/ai/efforts"
import { DEFAULT_MODEL } from "@/libs/ai/models"
import { formatRelativeDate } from "@/libs/format"
import { LAYOUT, RADIUS, TYPE, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import {
  deleteProject,
  getProject,
  getProjectChats,
  getProjectFiles,
  updateProject
} from "../api/projects"
import {
  FilesCard,
  InstructionsCard,
  MemoryCard,
  SkillsCard
} from "../components/cards"
import type { Project, ProjectChat, ProjectFile } from "../types"

interface Loaded {
  project: Project
  files: ProjectFile[]
  chats: ProjectChat[]
  skills: Skill[]
  projectSkillIds: string[]
}

/** /projects/<id>: el proyecto, su cuadro para empezar a chatear y su panel. */
export function ProjectDetailScreen({ id }: { id: string }) {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined)
  const wide = width >= LAYOUT.md
  // El panel va a la derecha cuando cabe al lado del sidebar.
  const twoColumns = width >= LAYOUT.lg + LAYOUT.sidebarWidth

  // La ruta la monta con `key={id}`: cada proyecto empieza cargando.
  useEffect(() => {
    let cancelled = false
    Promise.all([
      getProject(id),
      getProjectFiles(id),
      getProjectChats(id),
      getSkills(),
      getProjectSkills(id)
    ]).then(([project, files, chats, skills, projectSkillIds]) => {
      if (cancelled) return
      setLoaded(
        project ? { project, files, chats, skills, projectSkillIds } : null
      )
    })
    return () => {
      cancelled = true
    }
  }, [id])

  if (loaded === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.mutedForeground} />
      </View>
    )
  }

  if (loaded === null) {
    return (
      <View style={styles.center}>
        <Text variant="dialogTitle">No encontramos este proyecto.</Text>
        <Button onPress={() => router.replace(SITE.routes.projects as Href)}>
          Ver proyectos
        </Button>
      </View>
    )
  }

  const { project } = loaded
  const setProject = (change: Partial<Project>) =>
    setLoaded({ ...loaded, project: { ...project, ...change } })

  const panel = (
    <View style={[styles.panel, { backgroundColor: colors.sidebar }]}>
      <InstructionsCard
        projectId={project.id}
        instructions={project.instructions}
        onSaved={(instructions) => setProject({ instructions })}
      />
      <FilesCard
        projectId={project.id}
        initialFiles={loaded.files}
      />
      <SkillsCard
        projectId={project.id}
        skills={loaded.skills}
        initialSelected={loaded.projectSkillIds}
        onManage={() => shell.openSettings("skills")}
      />
      <MemoryCard
        projectId={project.id}
        memory={project.memory}
        updatedAt={project.memoryUpdatedAt}
        onSaved={(memory) =>
          setProject({ memory, memoryUpdatedAt: new Date().toISOString() })
        }
      />
    </View>
  )

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <PageBar
        title={project.name}
        parent={{ href: SITE.routes.projects, label: "Proyectos" }}
        onOpenSidebar={shell.openSidebar}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingHorizontal: wide ? 24 : 16,
            paddingTop: wide ? 32 : 16,
            flexDirection: twoColumns ? "row" : "column"
          }
        ]}
      >
        <View style={styles.main}>
          <ProjectHeader
            project={project}
            onChange={(change) => {
              setProject(change)
              shell.reloadLists()
            }}
          />
          <ChatStarter projectId={project.id} />
          <View>
            <Text
              variant="caption"
              tone="muted"
              style={styles.sectionTitle}
            >
              Conversaciones
            </Text>
            <ProjectChats chats={loaded.chats} />
          </View>
        </View>
        <View style={twoColumns ? styles.aside : undefined}>{panel}</View>
      </ScrollView>
    </View>
  )
}

/** Nombre, descripción y el menú ⋯ (editar o eliminar). */
function ProjectHeader({
  project,
  onChange
}: {
  project: Project
  onChange: (change: Partial<Project>) => void
}) {
  const shell = useShell()
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null)

  async function remove() {
    const result = await deleteProject(project.id)
    if (result.error) return result.error
    await shell.reloadLists()
    router.replace(SITE.routes.projects as Href)
  }

  return (
    <View style={styles.header}>
      <View style={styles.flex}>
        <Text
          style={[
            TYPE.display,
            width >= LAYOUT.md && { fontSize: 36, lineHeight: 40 }
          ]}
        >
          {project.name}
        </Text>
        {project.description !== "" && (
          <Text
            tone="muted"
            style={styles.description}
          >
            {project.description}
          </Text>
        )}
      </View>

      <Menu
        width={176}
        entries={[
          {
            label: "Editar",
            icon: PencilIcon,
            onSelect: () => setDialog("edit")
          },
          {
            label: "Eliminar",
            icon: Trash2Icon,
            destructive: true,
            onSelect: () => setDialog("delete")
          }
        ]}
        trigger={({ open, onPress }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Opciones del proyecto"
            onPress={onPress}
            style={({ pressed }) => [
              styles.more,
              (pressed || open) && { backgroundColor: colors.muted }
            ]}
          >
            <Icon
              icon={EllipsisIcon}
              size={20}
              color="mutedForeground"
            />
          </Pressable>
        )}
      />

      {dialog === "edit" && (
        <EditProjectDialog
          project={project}
          onClose={() => setDialog(null)}
          onSaved={(change) => {
            setDialog(null)
            onChange(change)
          }}
        />
      )}
      <ConfirmDialog
        open={dialog === "delete"}
        onClose={() => setDialog(null)}
        title="¿Eliminar proyecto?"
        confirmLabel="Eliminar"
        onConfirm={remove}
      >
        “{project.name}”, sus documentos y su memoria se borrarán para siempre.
        Sus conversaciones se conservan fuera del proyecto.
      </ConfirmDialog>
    </View>
  )
}

function EditProjectDialog({
  project,
  onClose,
  onSaved
}: {
  project: Project
  onClose: () => void
  onSaved: (change: { name: string; description: string }) => void
}) {
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description)
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const next = await updateProject(project.id, { name, description })
    setBusy(false)
    if (next.error) return setResult(next)
    onSaved({ name: name.trim(), description: description.trim() })
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Editar proyecto"
    >
      <Field
        label="Nombre"
        value={name}
        onChangeText={setName}
        maxLength={SITE.limits.projects.nameLength}
      />
      <Field
        label="Descripción"
        value={description}
        onChangeText={setDescription}
        placeholder="¿De qué trata?"
        maxLength={SITE.limits.projects.descriptionLength}
      />
      {result.error && <FormMessage result={result} />}
      <Button
        loading={busy}
        onPress={save}
        style={styles.end}
      >
        Guardar
      </Button>
    </Dialog>
  )
}

// Aquí no hay cola: el mensaje se envía en la conversación nueva.
const NO_QUEUE = { queue: [], remove: () => {} }

/**
 * El cuadro del chat en la página del proyecto: al enviar, abre una
 * conversación nueva allí con ese mensaje.
 */
function ChatStarter({ projectId }: { projectId: string }) {
  const shell = useShell()
  const { profile, chatModels, failedProviders } = shell
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)
  const [sent, setSent] = useState(false)
  const model = chatModels.find((item) => item.id === modelId) ?? DEFAULT_MODEL

  function start(text: string, files: FileUIPart[], skillId?: string) {
    savePendingStart({ projectId, text, files, skillId, modelId, effort })
    setSent(true)
    shell.startNewChat()
    router.push(`${SITE.routes.chat}?project=${projectId}` as Href)
  }

  return (
    <ChatForm
      status={sent ? "submitted" : "ready"}
      choice={{
        models: chatModels,
        failedProviders,
        model,
        onModelChange: setModelId,
        effort,
        onEffortChange: setEffort
      }}
      queue={NO_QUEUE}
      needsKey={profile.providers.length === 0}
      onNeedKey={() => shell.openSettings("providers")}
      onOpenSettings={shell.openSettings}
      onSend={start}
      onStop={() => {}}
    />
  )
}

function ProjectChats({ chats }: { chats: ProjectChat[] }) {
  const { colors } = useTheme()

  if (chats.length === 0) {
    return (
      <Text
        variant="small"
        tone="muted"
        style={[styles.noChats, { backgroundColor: colors.sidebar }]}
      >
        Aún no hay conversaciones. La primera empieza arriba.
      </Text>
    )
  }

  return (
    <View style={styles.chats}>
      {chats.map((chat) => (
        <Pressable
          key={chat.id}
          accessibilityRole="link"
          onPress={() => router.push(`${SITE.routes.chat}/${chat.id}` as Href)}
          style={({ pressed }) => [
            styles.chat,
            pressed && { backgroundColor: colors.muted }
          ]}
        >
          <Icon
            icon={MessageSquareIcon}
            color="mutedForeground"
          />
          <Text
            variant="label"
            numberOfLines={1}
            style={styles.flex}
          >
            {chat.title}
          </Text>
          <Text
            variant="xs"
            tone="muted"
          >
            {formatRelativeDate(chat.updatedAt)}
          </Text>
        </Pressable>
      ))}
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
    gap: 12,
    padding: 24
  },
  content: {
    width: "100%",
    maxWidth: 1152,
    alignSelf: "center",
    gap: 24,
    paddingBottom: 48
  },
  main: { flex: 1, minWidth: 0, gap: 24 },
  aside: { width: 352 },
  panel: { gap: 12, borderRadius: RADIUS.frame, padding: 12 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  description: { marginTop: 8, maxWidth: 672 },
  more: {
    marginTop: 4,
    width: 36,
    height: 36,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center"
  },
  end: { alignSelf: "flex-end" },
  sectionTitle: { paddingHorizontal: 12, paddingBottom: 8 },
  noChats: {
    borderRadius: RADIUS["2xl"],
    paddingHorizontal: 16,
    paddingVertical: 24,
    textAlign: "center"
  },
  chats: { gap: 2 },
  chat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 12,
    paddingVertical: 12
  }
})
