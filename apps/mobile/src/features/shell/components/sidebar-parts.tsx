import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { type Href } from "expo-router"
import {
  ChevronRightIcon,
  FolderIcon,
  FolderOpenIcon,
  type LucideIcon,
  PlusIcon,
  PuzzleIcon,
  SearchIcon,
  ServerIcon,
  SquarePenIcon,
  SwordsIcon
} from "lucide-react-native"
import { Icon } from "@/components/ui/icon"
import { LinkButton } from "@/components/ui/link-button"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { REMOTE_ROUTE } from "@/features/remote/routes"
import { IS_PHONE_OS, RADIUS, TOUCH, alpha, useTheme } from "@/theme"
import type {
  ChatActions,
  ChatProject,
  ChatSummary,
  ProjectActions
} from "../types"
import { ChatMenu } from "./chat-menu"
import { ProjectMenu } from "./project-menu"

/*
 * Las piezas del sidebar de la web (sidebar-nav, sidebar-section,
 * sidebar-chat-row, sidebar-project): filas de 36px, activo en lavado.
 */

// Las secciones de la app. Lo que venga se suma aquí.
const SECTIONS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: SITE.routes.projects, label: "Proyectos", icon: FolderIcon },
  { href: SITE.routes.extensions, label: "Extensiones", icon: PuzzleIcon },
  { href: SITE.routes.battle, label: "Batalla de modelos", icon: SwordsIcon },
  { href: REMOTE_ROUTE, label: "Tu servidor", icon: ServerIcon }
]

/** Arriba del sidebar: nueva conversación, buscar y las secciones de la app. */
export function SidebarNav({
  pathname,
  onNewChat,
  onSearch,
  onNavigate
}: {
  pathname: string
  onNewChat: () => void
  onSearch: () => void
  onNavigate: () => void
}) {
  const { colors } = useTheme()

  return (
    <View
      accessibilityRole="menu"
      accessibilityLabel="Secciones"
      style={styles.nav}
    >
      <LinkButton
        href={SITE.routes.chat as Href}
        onPress={onNewChat}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        <Icon icon={SquarePenIcon} />
        <Text variant="label">Nueva conversación</Text>
      </LinkButton>

      <Pressable
        accessibilityRole="button"
        onPress={onSearch}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        <Icon
          icon={SearchIcon}
          color={alpha(colors.foreground, 0.85)}
        />
        <Text
          variant="small"
          style={{ color: alpha(colors.foreground, 0.85) }}
        >
          Buscar
        </Text>
      </Pressable>

      {SECTIONS.map(({ href, label, icon }) => {
        const active = pathname === href
        return (
          <LinkButton
            key={href}
            href={href as Href}
            onPress={onNavigate}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.row,
              (active || pressed) && { backgroundColor: colors.muted }
            ]}
          >
            <Icon
              icon={icon}
              color={
                active ? colors.foreground : alpha(colors.foreground, 0.85)
              }
            />
            <Text
              variant={active ? "label" : "small"}
              style={{
                color: active
                  ? colors.foreground
                  : alpha(colors.foreground, 0.85)
              }}
            >
              {label}
            </Text>
          </LinkButton>
        )
      })}
    </View>
  )
}

/**
 * Grupo plegable del sidebar ("Fijadas", "Recientes", "Tus proyectos"); sus
 * acciones van a la derecha (en la web aparecen al pasar el mouse; en el
 * teléfono, siempre).
 */
export function SidebarSection({
  title,
  actions,
  children
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(true)

  return (
    <View accessibilityLabel={title}>
      <View style={styles.sectionHeader}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={styles.sectionToggle}
        >
          <Text
            variant="caption"
            tone="muted"
          >
            {title}
          </Text>
          <View style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }}>
            <Icon
              icon={ChevronRightIcon}
              size={12}
              color="mutedForeground"
            />
          </View>
        </Pressable>
        {actions && <View style={styles.sectionActions}>{actions}</View>}
      </View>
      {open && <View style={styles.sectionBody}>{children}</View>}
    </View>
  )
}

/** Una conversación del sidebar: su título y, a la derecha, su menú. */
export function SidebarChatRow({
  chat,
  activeId,
  projects,
  actions,
  onNavigate
}: {
  chat: ChatSummary
  activeId: string | undefined
  projects: ChatProject[]
  actions: ChatActions
  onNavigate: () => void
}) {
  const { colors } = useTheme()
  const active = chat.id === activeId

  return (
    <View style={styles.chatRow}>
      <LinkButton
        href={`${SITE.routes.chat}/${chat.id}` as Href}
        onPress={onNavigate}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          styles.chatLink,
          (active || pressed) && { backgroundColor: colors.muted }
        ]}
      >
        <Text
          variant={active ? "label" : "small"}
          tone={active ? "default" : "muted"}
          numberOfLines={1}
        >
          {chat.title}
        </Text>
      </LinkButton>
      <View style={styles.chatMenu}>
        <ChatMenu
          chat={chat}
          projects={projects}
          actions={actions}
        />
      </View>
    </View>
  )
}

/** Un proyecto como rama del sidebar, con sus conversaciones debajo. */
export function SidebarProject({
  project,
  chats,
  activeChatId,
  active,
  projects,
  actions,
  projectActions,
  onNavigate
}: {
  project: ChatProject
  chats: ChatSummary[]
  activeChatId: string | undefined
  /** Su página está abierta (se resalta). */
  active: boolean
  projects: ChatProject[]
  actions: ChatActions
  projectActions: ProjectActions
  onNavigate: () => void
}) {
  const { colors } = useTheme()
  const holdsActive = chats.some((chat) => chat.id === activeChatId)
  const [expanded, setExpanded] = useState(holdsActive || active)

  return (
    <View>
      <View
        style={[styles.projectRow, active && { backgroundColor: colors.muted }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${expanded ? "Ocultar" : "Mostrar"} conversaciones de “${project.name}”`}
          onPress={() => setExpanded(!expanded)}
          hitSlop={4}
          style={({ pressed }) => [
            styles.folder,
            pressed && { backgroundColor: colors.background }
          ]}
        >
          <Icon
            icon={expanded ? FolderOpenIcon : FolderIcon}
            color={active ? "foreground" : "mutedForeground"}
          />
        </Pressable>
        <LinkButton
          href={`${SITE.routes.projects}/${project.id}` as Href}
          onPress={onNavigate}
          accessibilityState={{ selected: active }}
          style={({ pressed }) => [
            styles.projectLink,
            pressed && { backgroundColor: colors.muted }
          ]}
        >
          <Text
            variant={active ? "label" : "small"}
            tone={active ? "default" : "muted"}
            numberOfLines={1}
          >
            {project.name}
          </Text>
        </LinkButton>
        <LinkButton
          href={`${SITE.routes.chat}?project=${project.id}` as Href}
          onPress={onNavigate}
          accessibilityLabel={`Nueva conversación en “${project.name}”`}
          style={({ pressed }) => [
            styles.folder,
            pressed && { backgroundColor: colors.background }
          ]}
        >
          <Icon
            icon={PlusIcon}
            size={14}
            color="mutedForeground"
          />
        </LinkButton>
        <ProjectMenu
          name={project.name}
          onRename={(name) => projectActions.rename(project.id, name)}
          onDelete={() => projectActions.remove(project.id)}
        />
      </View>
      {expanded && chats.length > 0 && (
        <View style={styles.projectChats}>
          {chats.map((chat) => (
            <SidebarChatRow
              key={chat.id}
              chat={chat}
              activeId={activeChatId}
              projects={projects}
              actions={actions}
              onNavigate={onNavigate}
            />
          ))}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  nav: { gap: 2, paddingHorizontal: 12 },
  row: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 10
  },
  sectionHeader: {
    minHeight: IS_PHONE_OS ? 40 : 32,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 4
  },
  sectionToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  sectionActions: { marginLeft: "auto", flexDirection: "row", gap: 2 },
  sectionBody: { marginTop: 2, gap: 2 },
  chatRow: { justifyContent: "center" },
  chatLink: {
    minHeight: TOUCH,
    justifyContent: "center",
    borderRadius: RADIUS.lg,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 36
  },
  chatMenu: { position: "absolute", right: 6 },
  projectRow: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderRadius: RADIUS.lg,
    paddingRight: 4
  },
  folder: {
    width: IS_PHONE_OS ? 32 : 24,
    height: IS_PHONE_OS ? 32 : 24,
    marginLeft: 6,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  projectLink: {
    flex: 1,
    height: "100%",
    justifyContent: "center",
    borderRadius: RADIUS.lg,
    paddingLeft: 8
  },
  projectChats: { marginTop: 2, gap: 2, paddingLeft: 20 },
  flex: { flex: 1 }
})
