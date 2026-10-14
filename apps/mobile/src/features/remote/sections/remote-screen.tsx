import { useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import { type Href, router } from "expo-router"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FormMessage } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"
import { useShell } from "@/features/shell"
import { formatRelativeDate } from "@/libs/format"
import { LAYOUT, RADIUS, useTheme } from "@/theme"
import { createRemoteThread, listRemoteThreads } from "../api/remote"
import { RemoteHeader } from "../components/remote-header"
import { readRemote } from "../libs/remote-instance"
import { REMOTE_ROUTE } from "../routes"
import type { RemoteThread } from "../types"

/** /remoto: tus conversaciones con el agente de tu servidor y empezar otra. */
export function RemoteScreen() {
  const shell = useShell()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const [server, setServer] = useState<string | null>()
  const [threads, setThreads] = useState<RemoteThread[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void loadThreads().then((loaded) => {
      if (!active) return
      setServer(loaded.server)
      if ("error" in loaded) setError(loaded.error)
      else setThreads(loaded.threads)
    })
    return () => {
      active = false
    }
  }, [])

  async function start() {
    setBusy(true)
    const result = await createRemoteThread()
    setBusy(false)
    if ("error" in result) return setError(result.error)
    router.navigate(`${REMOTE_ROUTE}/${result.id}` as Href)
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <RemoteHeader
        title="Tu servidor"
        serverName={server ?? "sin conectar"}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {server === null ? (
          <>
            <Text tone="muted">
              Aún no agregas tu servidor. Hazlo en Configuración → Instancia
              remota.
            </Text>
            <Button
              onPress={() => shell.openSettings("remote")}
              label="Abrir Instancia remota"
            />
          </>
        ) : (
          <>
            <Button
              loading={busy}
              onPress={() => void start()}
              label="Nueva conversación"
            />
            <FormMessage result={{ error }} />
            {threads.length === 0 && !error ? (
              <Text tone="muted">
                Aún no hay conversaciones en tu servidor.
              </Text>
            ) : (
              threads.map((thread) => (
                <Pressable
                  key={thread.id}
                  accessibilityRole="link"
                  onPress={() =>
                    router.navigate(`${REMOTE_ROUTE}/${thread.id}` as Href)
                  }
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: colors.muted }
                  ]}
                >
                  <Text
                    variant="small"
                    numberOfLines={1}
                    style={styles.grow}
                  >
                    {thread.title}
                  </Text>
                  <Text
                    variant="xs"
                    tone="muted"
                  >
                    {formatRelativeDate(thread.updatedAt)}
                  </Text>
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: LAYOUT.chatWidth,
    alignSelf: "center",
    padding: 16,
    gap: 12
  },
  row: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  grow: { flex: 1, minWidth: 0 }
})

/** Tu servidor (su nombre) y sus conversaciones. */
async function loadThreads(): Promise<
  | { server: string | null; threads: RemoteThread[] }
  | { server: string; error: string }
> {
  const remote = await readRemote()
  if (!remote) return { server: null, threads: [] }
  const list = await listRemoteThreads()
  return "error" in list
    ? { server: remote.name, error: list.error }
    : { server: remote.name, threads: list }
}
