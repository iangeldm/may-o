import { type ReactNode, useEffect, useMemo, useState } from "react"
import {
  Animated,
  BackHandler,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type Href } from "expo-router"
import { LayoutGridIcon, PlusIcon, XIcon } from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"
import { Icon } from "@/components/ui/icon"
import { LinkButton } from "@/components/ui/link-button"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import {
  IS_PHONE_OS,
  LAYOUT,
  RADIUS,
  useReducedMotion,
  useTheme
} from "@/theme"
import type {
  ChatActions,
  ChatProject,
  ChatSummary,
  ProjectActions
} from "../types"
import {
  SidebarChatRow,
  SidebarNav,
  SidebarProject,
  SidebarSection
} from "./sidebar-parts"

interface ChatSidebarProps {
  chats: ChatSummary[]
  projects: ChatProject[]
  activeId?: string
  pathname: string
  /** En ancho de escritorio es una columna fija; si no, se abre encima. */
  docked: boolean
  open: boolean
  /** Deslizar desde el borde izquierdo lo abre (teléfono). */
  onOpen: () => void
  onClose: () => void
  onNewChat: () => void
  onSearch: () => void
  chatActions: ChatActions
  projectActions: ProjectActions
  footer: ReactNode
}

// Lo que se desvanece al final de la lista (el `mask-image` de la web).
const FADE = 32

/**
 * El sidebar de la web: 288px en el tono estante, sin borde. En el teléfono
 * se abre encima, sobre un velo negro al 40%.
 */
export function ChatSidebar({
  chats,
  projects,
  activeId,
  pathname,
  docked,
  open,
  onOpen,
  onClose,
  onNewChat,
  onSearch,
  chatActions,
  projectActions,
  footer
}: ChatSidebarProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const reduced = useReducedMotion()
  const slide = useSlide(open || docked, reduced)
  // En el teléfono ocupa casi todo el ancho (deja ver que la página sigue ahí).
  const width = docked
    ? LAYOUT.sidebarWidth
    : Math.min(320, Math.round(window.width * 0.86))
  const gestures = useDrawerGestures(slide, width, open, onOpen, onClose)

  // En Android, "atrás" cierra el menú antes que la pantalla.
  useEffect(() => {
    if (docked || !open) return
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        onClose()
        return true
      }
    )
    return () => subscription.remove()
  }, [docked, open, onClose])

  const pageProjectId = projects.find(
    (project) => pathname === `${SITE.routes.projects}/${project.id}`
  )?.id

  // Las fijadas van en su propia sección, no se repiten en las demás.
  const pinnedChats = chats.filter((chat) => chat.pinned)
  const otherChats = chats.filter((chat) => !chat.pinned)
  const projectIds = new Set(projects.map((project) => project.id))
  const looseChats = otherChats.filter(
    (chat) => !chat.project || !projectIds.has(chat.project.id)
  )

  const panel = (
    <View
      style={[
        styles.panel,
        {
          width,
          backgroundColor: colors.sidebar,
          paddingTop: insets.top,
          paddingBottom: insets.bottom
        }
      ]}
    >
      <View style={styles.brand}>
        <LinkButton
          href={SITE.routes.home as Href}
          onPress={onClose}
        >
          <Text variant="wordmark">{SITE.brand.name}</Text>
        </LinkButton>
        {!docked && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar menú"
            onPress={onClose}
            hitSlop={8}
            style={({ pressed }) => [
              styles.close,
              pressed && { backgroundColor: colors.muted }
            ]}
          >
            <Icon
              icon={XIcon}
              size={20}
              color="mutedForeground"
            />
          </Pressable>
        )}
      </View>

      <SidebarNav
        pathname={pathname}
        onNewChat={onNewChat}
        onSearch={onSearch}
        onNavigate={onClose}
      />

      <View style={styles.lists}>
        <ScrollView contentContainerStyle={styles.listsContent}>
          {pinnedChats.length > 0 && (
            <SidebarSection title="Fijadas">
              {pinnedChats.map((chat) => (
                <SidebarChatRow
                  key={chat.id}
                  chat={chat}
                  activeId={activeId}
                  projects={projects}
                  actions={chatActions}
                  onNavigate={onClose}
                />
              ))}
            </SidebarSection>
          )}

          {projects.length > 0 && (
            <SidebarSection
              title="Tus proyectos"
              actions={
                <>
                  <SectionAction
                    href={SITE.routes.projects}
                    label="Ver todos los proyectos"
                    icon={LayoutGridIcon}
                    onPress={onClose}
                  />
                  <SectionAction
                    href={`${SITE.routes.projects}?new=1`}
                    label="Nuevo proyecto"
                    icon={PlusIcon}
                    onPress={onClose}
                  />
                </>
              }
            >
              {projects.map((project) => (
                <SidebarProject
                  key={project.id}
                  project={project}
                  chats={otherChats.filter(
                    (chat) => chat.project?.id === project.id
                  )}
                  activeChatId={activeId}
                  active={project.id === pageProjectId}
                  projects={projects}
                  actions={chatActions}
                  projectActions={projectActions}
                  onNavigate={onClose}
                />
              ))}
            </SidebarSection>
          )}

          {looseChats.length > 0 && (
            <SidebarSection title="Recientes">
              {looseChats.map((chat) => (
                <SidebarChatRow
                  key={chat.id}
                  chat={chat}
                  activeId={activeId}
                  projects={projects}
                  actions={chatActions}
                  onNavigate={onClose}
                />
              ))}
            </SidebarSection>
          )}
        </ScrollView>
        <Fade color={colors.sidebar} />
      </View>

      <View style={styles.footer}>{footer}</View>
    </View>
  )

  if (docked) return panel

  return (
    <View
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, styles.overlay]}
    >
      {!open && (
        <View
          {...gestures.edge.panHandlers}
          style={styles.edge}
        />
      )}
      <Animated.View
        pointerEvents={open ? "auto" : "none"}
        style={[StyleSheet.absoluteFill, styles.veil, { opacity: slide }]}
      >
        <Pressable
          accessibilityLabel="Cerrar menú"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        {...gestures.drawer.panHandlers}
        pointerEvents={open ? "auto" : "none"}
        style={[
          styles.drawer,
          {
            transform: [
              {
                translateX: slide.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-width, 0]
                })
              }
            ]
          }
        ]}
      >
        {panel}
      </Animated.View>
    </View>
  )
}

/** Los íconos de 24px junto al título de una sección (ver todos, nuevo). */
function SectionAction({
  href,
  label,
  icon,
  onPress
}: {
  href: string
  label: string
  icon: typeof PlusIcon
  onPress: () => void
}) {
  const { colors } = useTheme()
  return (
    <LinkButton
      href={href as Href}
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [
        styles.action,
        pressed && { backgroundColor: colors.muted }
      ]}
    >
      <Icon
        icon={icon}
        size={14}
        color="mutedForeground"
      />
    </LinkButton>
  )
}

/** El final de la lista se funde con el sidebar en vez de cortarse. */
function Fade({ color }: { color: string }) {
  return (
    <View
      pointerEvents="none"
      style={styles.fade}
    >
      <Svg
        width="100%"
        height={FADE}
      >
        <Defs>
          <LinearGradient
            id="sidebar-fade"
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <Stop
              offset="0"
              stopColor={color}
              stopOpacity={0}
            />
            <Stop
              offset="1"
              stopColor={color}
              stopOpacity={1}
            />
          </LinearGradient>
        </Defs>
        <Rect
          width="100%"
          height={FADE}
          fill="url(#sidebar-fade)"
        />
      </Svg>
    </View>
  )
}

/**
 * 0 = cerrado, 1 = abierto; 200ms ease-out como la web. Con "Reducir
 * movimiento" aparece y desaparece sin deslizarse.
 */
function useSlide(open: boolean, reduced: boolean) {
  const [value] = useState(() => new Animated.Value(open ? 1 : 0))

  // Al montar ya está donde debe: la animación no se nota.
  useEffect(() => {
    Animated.timing(value, {
      toValue: open ? 1 : 0,
      duration: reduced ? 0 : 200,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true
    }).start()
  }, [open, value, reduced])

  return value
}

// Lo que hay que arrastrar (fracción del ancho) o la velocidad para decidir.
const SNAP = 0.35
const FLING = 0.5

/**
 * Los gestos del menú en el teléfono: deslizar desde el borde izquierdo lo
 * abre y arrastrarlo hacia la izquierda lo cierra; a medio camino, vuelve.
 */
function useDrawerGestures(
  slide: Animated.Value,
  width: number,
  open: boolean,
  onOpen: () => void,
  onClose: () => void
) {
  return useMemo(() => {
    const settle = (toOpen: boolean) => {
      if (toOpen === open) {
        Animated.timing(slide, {
          toValue: open ? 1 : 0,
          duration: 150,
          useNativeDriver: true
        }).start()
      } else if (toOpen) {
        onOpen()
      } else {
        onClose()
      }
    }
    const horizontal = (dx: number, dy: number) =>
      Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5

    const edge = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dx > 0 && horizontal(g.dx, g.dy),
      onPanResponderMove: (_, g) =>
        slide.setValue(Math.min(1, Math.max(0, g.dx / width))),
      onPanResponderRelease: (_, g) =>
        settle(g.dx > width * SNAP || g.vx > FLING),
      onPanResponderTerminate: () => settle(false)
    })

    const drawer = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dx < 0 && horizontal(g.dx, g.dy),
      onPanResponderMove: (_, g) =>
        slide.setValue(Math.min(1, Math.max(0, 1 + g.dx / width))),
      onPanResponderRelease: (_, g) =>
        settle(!(g.dx < -width * SNAP || g.vx < -FLING)),
      onPanResponderTerminate: () => settle(true)
    })

    return { edge, drawer }
  }, [slide, width, open, onOpen, onClose])
}

const styles = StyleSheet.create({
  panel: { flex: 1 },
  brand: {
    height: LAYOUT.topBarHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 20,
    paddingRight: 12
  },
  close: { padding: 6, borderRadius: RADIUS.md },
  lists: { flex: 1, marginTop: 20 },
  listsContent: { gap: 16, paddingHorizontal: 12, paddingBottom: 24 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: FADE },
  action: {
    width: IS_PHONE_OS ? 32 : 24,
    height: IS_PHONE_OS ? 32 : 24,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  footer: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 },
  // Por encima de todo, también de las sombras de Android (`elevation`), que
  // ignoran el zIndex.
  overlay: { zIndex: 40, elevation: 40 },
  veil: { backgroundColor: "rgba(0,0,0,0.4)" },
  drawer: { position: "absolute", top: 0, bottom: 0, left: 0 },
  // La franja del borde izquierdo que abre el menú al deslizar.
  edge: { position: "absolute", top: 0, bottom: 0, left: 0, width: 20 }
})
