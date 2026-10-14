import { type ReactNode, useState } from "react"
import { StyleSheet, View, useWindowDimensions } from "react-native"
import { usePathname } from "expo-router"
import { SITE } from "@/config/site"
import { SettingsDialog } from "@/features/user/components/settings-dialog"
import { UserMenu } from "@/features/user/components/user-menu"
import { LAYOUT, useTheme } from "@/theme"
import { useShell } from "../shell-provider"
import { ChatSidebar } from "./chat-sidebar"
import { SearchDialog } from "./search-dialog"

/**
 * El marco de la app (sidebar, menú de usuario, buscar y Configuración). Desde
 * 768px el sidebar es una columna; antes, se abre encima.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const shell = useShell()
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const pathname = usePathname()
  const [searching, setSearching] = useState(false)
  const docked = width >= LAYOUT.md

  // La conversación abierta: /chat/<id>, o la nueva en /chat.
  const chatPrefix = `${SITE.routes.chat}/`
  const activeId = pathname.startsWith(chatPrefix)
    ? pathname.slice(chatPrefix.length)
    : pathname === SITE.routes.chat
      ? shell.newChatId
      : undefined

  const sidebar = (
    <ChatSidebar
      chats={shell.chats}
      projects={shell.projects}
      activeId={activeId}
      pathname={pathname}
      docked={docked}
      open={shell.sidebarOpen}
      onOpen={shell.openSidebar}
      onClose={shell.closeSidebar}
      onNewChat={shell.startNewChat}
      onSearch={() => {
        shell.closeSidebar()
        setSearching(true)
      }}
      chatActions={shell.chatActions}
      projectActions={shell.projectActions}
      footer={
        <UserMenu
          profile={shell.profile}
          onOpenSettings={shell.openSettings}
        />
      }
    />
  )

  return (
    <View style={[styles.frame, { backgroundColor: colors.background }]}>
      {docked && sidebar}
      <View style={styles.page}>{children}</View>
      {/* Encima de la página: va después para taparla (también en Android). */}
      {!docked && sidebar}

      <SearchDialog
        open={searching}
        onClose={() => setSearching(false)}
        recentChats={shell.chats}
      />
      <SettingsDialog
        tab={shell.settingsTab}
        onTabChange={shell.openSettings}
        profile={shell.profile}
        models={shell.models}
        chatModels={shell.chatModels}
        failedProviders={shell.failedProviders}
        onProfileChange={shell.reloadProfile}
        onChatsChange={shell.reloadLists}
        wide={docked}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  frame: { flex: 1, flexDirection: "row" },
  page: { flex: 1, minWidth: 0 }
})
