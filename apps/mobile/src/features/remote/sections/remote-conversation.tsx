import { useEffect, useState } from "react"
import { KeyboardAvoidingView, StyleSheet, TextInput, View } from "react-native"
import { ArrowUpIcon, SquareIcon } from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { MessageList } from "@/features/chat/components/message-list"
import type { ChatMessage } from "@/features/chat/types"
import type { ModelInfo } from "@/libs/ai/models"
import { PROVIDERS, type ProviderId } from "@/libs/ai/providers"
import { KEYBOARD_BEHAVIOR, LAYOUT, RADIUS, sans, useTheme } from "@/theme"
import { getRemoteMe, getRemoteThread } from "../api/remote"
import { RemoteHeader } from "../components/remote-header"
import { useRemoteChat } from "../hooks/use-remote-chat"
import { readRemote } from "../libs/remote-instance"

interface Loaded {
  title: string
  messages: ChatMessage[]
  server: string
  model: ModelInfo
}

/** Una conversación con el agente de tu servidor (todo se guarda allá). */
export function RemoteConversationScreen({ id }: { id: string }) {
  const insets = useSafeAreaInsets()
  const [loaded, setLoaded] = useState<Loaded | { error: string } | null>(null)

  useEffect(() => {
    let active = true
    void (async () => {
      const remote = await readRemote()
      const [thread, me] = await Promise.all([
        getRemoteThread(id),
        getRemoteMe()
      ])
      if (!active) return
      if (!remote)
        return setLoaded({ error: "Agrega tu servidor en Configuración." })
      if ("error" in thread) return setLoaded(thread)
      setLoaded({
        title: thread.thread.title,
        messages: thread.messages as ChatMessage[],
        server: remote.name,
        model: modelOf(me?.settings.model, remote.name)
      })
    })()
    return () => {
      active = false
    }
  }, [id])

  if (!loaded || "error" in loaded) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <RemoteHeader
          title="Tu servidor"
          serverName=""
        />
        {loaded && (
          <Text
            tone="destructive"
            style={styles.notice}
          >
            {loaded.error}
          </Text>
        )}
      </View>
    )
  }
  return (
    <RemoteChat
      id={id}
      loaded={loaded}
    />
  )
}

function RemoteChat({ id, loaded }: { id: string; loaded: Loaded }) {
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const [text, setText] = useState("")
  const chat = useRemoteChat(id, loaded.messages)

  function submit() {
    const value = text.trim()
    if (!value || chat.busy) return
    setText("")
    void chat.send(value)
  }

  return (
    <KeyboardAvoidingView
      behavior={KEYBOARD_BEHAVIOR}
      style={[styles.screen, { paddingTop: insets.top }]}
    >
      <RemoteHeader
        title={loaded.title}
        serverName={loaded.server}
      />
      {chat.messages.length === 0 ? (
        <View style={styles.empty}>
          <Text variant="dialogTitle">¿Qué hacemos en {loaded.server}?</Text>
          <Text
            variant="small"
            tone="muted"
            style={styles.center}
          >
            El agente de tu servidor trabaja allá, con sus claves y permisos.
            Todo queda guardado en el servidor.
          </Text>
        </View>
      ) : (
        <MessageList
          messages={chat.messages}
          models={[loaded.model]}
          pickableModels={[]}
          modelId={loaded.model.id}
          status={chat.status}
          error={chat.error}
          onRegenerate={() => {}}
          onEdit={() => {}}
          onToolApproval={chat.answerApproval}
          openArtifactId={null}
          onOpenArtifact={() => {}}
        />
      )}
      <View
        style={[
          styles.composer,
          { backgroundColor: colors.muted, marginBottom: 8 + insets.bottom }
        ]}
      >
        <TextInput
          accessibilityLabel="Mensaje"
          value={text}
          onChangeText={setText}
          placeholder="Escríbele a tu agente…"
          placeholderTextColor={colors.mutedForeground}
          multiline
          style={[styles.input, { color: colors.foreground }]}
        />
        {chat.busy ? (
          <Button
            size="icon"
            accessibilityLabel="Detener respuesta"
            onPress={() => void chat.stop()}
          >
            <Icon
              icon={SquareIcon}
              color="background"
            />
          </Button>
        ) : (
          <Button
            size="icon"
            accessibilityLabel="Enviar"
            disabled={!text.trim()}
            onPress={submit}
          >
            <Icon
              icon={ArrowUpIcon}
              color="background"
            />
          </Button>
        )}
      </View>
    </KeyboardAvoidingView>
  )
}

/** El modelo de tu servidor, para firmar las respuestas. */
function modelOf(id: string | undefined, server: string): ModelInfo {
  const modelId = id || "openrouter:sin-modelo"
  return {
    id: modelId,
    name: `${modelId.slice(modelId.indexOf(":") + 1)} · ${server}`,
    provider: server,
    // La firma muestra el proveedor del id; OpenRouter si no es uno conocido.
    source: (PROVIDERS.some((item) => item.id === modelId.split(":")[0])
      ? modelId.split(":")[0]
      : "openrouter") as ProviderId,
    contextLength: 0,
    vision: false,
    reasoning: false,
    tools: true,
    free: false
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  notice: { padding: 16 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24
  },
  center: { textAlign: "center" },
  composer: {
    width: "100%",
    maxWidth: LAYOUT.chatWidth,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    borderRadius: RADIUS["2xl"],
    padding: 8,
    marginHorizontal: 16
  },
  input: {
    flex: 1,
    maxHeight: 160,
    minHeight: 40,
    paddingHorizontal: 8,
    paddingTop: 10,
    fontFamily: sans(400),
    fontSize: 16
  }
})
