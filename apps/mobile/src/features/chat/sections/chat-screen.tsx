import { useEffect, useState } from "react"
import { ActivityIndicator, StyleSheet, View } from "react-native"
import { type Href, router, useLocalSearchParams } from "expo-router"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import type { Effort } from "@/libs/ai/efforts"
import { useTheme } from "@/theme"
import { getChat, getMessages } from "../api/chats"
import { peekPendingStart } from "../libs/pending-start"
import type { ChatDetail, ChatMessage } from "../types"
import { Conversation } from "./conversation"

/**
 * El modelo y el esfuerzo elegidos duran mientras la app está abierta (en la
 * web, mientras dura la página): empiezan en los de Configuración.
 */
function useModelChoice() {
  const { profile } = useShell()
  const [modelId, setModelId] = useState(profile.defaultModel)
  const [effort, setEffort] = useState<Effort>(profile.defaultEffort)
  return { modelId, setModelId, effort, setEffort }
}

/**
 * /chat: una conversación nueva (su id cambia con "Nueva conversación"). Con
 * `?project=<id>` nace en ese proyecto y, si se empezó en su página, envía
 * ese primer mensaje al abrir.
 */
export function NewChatScreen() {
  const shell = useShell()
  const { project: projectId } = useLocalSearchParams<{ project?: string }>()

  return (
    <NewChat
      key={`${shell.newChatId}:${projectId ?? ""}`}
      projectId={projectId}
    />
  )
}

function NewChat({ projectId }: { projectId: string | undefined }) {
  const shell = useShell()
  // Si se empezó en la página del proyecto, trae su mensaje, modelo y esfuerzo.
  const [start] = useState(() =>
    projectId ? peekPendingStart(projectId) : null
  )
  const [modelId, setModelId] = useState(
    start?.modelId ?? shell.profile.defaultModel
  )
  const [effort, setEffort] = useState<Effort>(
    start?.effort ?? shell.profile.defaultEffort
  )
  const project = shell.projects.find((item) => item.id === projectId) ?? null

  function newChat() {
    shell.startNewChat()
    if (projectId) router.replace(SITE.routes.chat as Href)
  }

  return (
    <Conversation
      chatId={shell.newChatId}
      project={project}
      initialMessages={[]}
      initialStart={start}
      modelId={modelId}
      onModelChange={setModelId}
      effort={effort}
      onEffortChange={setEffort}
      onNewChat={newChat}
      initialPermissionMode="manual"
    />
  )
}

type Loaded =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; chat: ChatDetail; messages: ChatMessage[] }

/** /chat/<id>: una conversación guardada (404 si no existe o es de otra persona). */
export function SavedChatScreen({ id }: { id: string }) {
  const shell = useShell()
  const { colors } = useTheme()
  const choice = useModelChoice()
  const [loaded, setLoaded] = useState<Loaded>({ status: "loading" })

  // La ruta la monta con `key={id}`: cada conversación empieza cargando.
  useEffect(() => {
    let cancelled = false
    Promise.all([getChat(id), getMessages(id)]).then(([chat, messages]) => {
      if (cancelled) return
      setLoaded(
        chat ? { status: "ready", chat, messages } : { status: "missing" }
      )
    })
    return () => {
      cancelled = true
    }
  }, [id])

  function newChat() {
    shell.startNewChat()
    router.navigate(SITE.routes.chat as Href)
  }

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
        <Text variant="dialogTitle">No encontramos esta conversación.</Text>
        <Text
          variant="small"
          tone="muted"
        >
          Puede que la hayas borrado o que sea de otra cuenta.
        </Text>
        <Button onPress={newChat}>Nueva conversación</Button>
      </View>
    )
  }

  // El proyecto del sidebar (cambia al moverla); si aún no está, el guardado.
  const fromList = shell.chats.find((item) => item.id === id)
  const projectId = (fromList ? fromList.project : loaded.chat.project)?.id
  const project = shell.projects.find((item) => item.id === projectId) ?? null

  return (
    <Conversation
      key={id}
      chatId={id}
      project={project}
      initialMessages={loaded.messages}
      modelId={choice.modelId}
      onModelChange={choice.setModelId}
      effort={choice.effort}
      onEffortChange={choice.setEffort}
      onNewChat={newChat}
      initialPermissionMode={loaded.chat.permissionMode}
    />
  )
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24
  }
})
