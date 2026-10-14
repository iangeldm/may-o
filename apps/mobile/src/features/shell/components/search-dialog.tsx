import { useEffect, useState } from "react"
import { Pressable, StyleSheet, TextInput, View } from "react-native"
import { type Href, router } from "expo-router"
import { ArchiveIcon, MessageSquareIcon, SearchIcon } from "lucide-react-native"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { searchChats } from "@/features/chat/api/search"
import type { ChatSearchResult } from "@/features/chat/types"
import { IS_PHONE_OS, RADIUS, TOUCH, sans, useTheme } from "@/theme"
import type { ChatSummary } from "../types"

// Espera a que dejes de escribir antes de buscar.
const DELAY_MS = 250

/** Busca en tus conversaciones (título y mensajes); sin texto, las recientes. */
export function SearchDialog({
  open,
  onClose,
  recentChats
}: {
  open: boolean
  onClose: () => void
  recentChats: ChatSummary[]
}) {
  const { colors } = useTheme()
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<ChatSearchResult[] | null>([])
  const text = query.trim()

  useEffect(() => {
    if (!text) return
    let current = true
    const timer = setTimeout(async () => {
      setResults(null)
      const found = await searchChats(text).catch(() => [])
      if (current) setResults(found)
    }, DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [text])

  function go(id: string) {
    close()
    router.push(`${SITE.routes.chat}/${id}` as Href)
  }

  function close() {
    setQuery("")
    onClose()
  }

  const rows: {
    id: string
    title: string
    caption: string | null
    archived: boolean
  }[] = text
    ? (results ?? []).map((item) => ({
        id: item.id,
        title: item.title,
        caption: item.snippet ?? item.projectName,
        archived: item.archived
      }))
    : recentChats.slice(0, 8).map((chat) => ({
        id: chat.id,
        title: chat.title,
        caption: chat.project?.name ?? null,
        archived: false
      }))

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Buscar"
      maxWidth={560}
    >
      <View style={[styles.box, { backgroundColor: colors.sidebar }]}>
        <Icon
          icon={SearchIcon}
          color="mutedForeground"
        />
        <TextInput
          accessibilityLabel="Buscar conversaciones"
          value={query}
          onChangeText={setQuery}
          placeholder="Busca en tus conversaciones…"
          placeholderTextColor={colors.mutedForeground}
          maxLength={SITE.limits.chat.searchLength}
          autoFocus
          style={[styles.input, { color: colors.foreground }]}
        />
      </View>

      <Text
        variant="caption"
        tone="muted"
      >
        {text ? "Resultados" : "Recientes"}
      </Text>

      {text && results === null ? (
        <Text
          variant="small"
          tone="muted"
        >
          Buscando…
        </Text>
      ) : rows.length === 0 ? (
        <Text
          variant="small"
          tone="muted"
        >
          {text
            ? "Ninguna conversación coincide."
            : "Aún no hay conversaciones."}
        </Text>
      ) : (
        <View style={styles.list}>
          {rows.map((row) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              onPress={() => go(row.id)}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.muted }
              ]}
            >
              <Icon
                icon={row.archived ? ArchiveIcon : MessageSquareIcon}
                color="mutedForeground"
              />
              <View style={styles.texts}>
                <Text
                  variant="label"
                  numberOfLines={1}
                >
                  {row.title}
                </Text>
                {row.caption ? (
                  <Text
                    variant="xs"
                    tone="muted"
                    numberOfLines={1}
                  >
                    {row.caption}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  box: {
    minHeight: TOUCH + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  input: {
    flex: 1,
    minHeight: TOUCH,
    fontFamily: sans(400),
    fontSize: IS_PHONE_OS ? 17 : 15
  },
  list: { gap: 2 },
  row: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  texts: { flex: 1, gap: 2 }
})
