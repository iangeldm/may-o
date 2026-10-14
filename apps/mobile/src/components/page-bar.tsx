import type { ReactNode } from "react"
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native"
import { type Href } from "expo-router"
import { ChevronRightIcon, MenuIcon } from "lucide-react-native"
import { LinkButton } from "@/components/ui/link-button"
import { LAYOUT, RADIUS, useTheme } from "@/theme"
import { Icon } from "./ui/icon"
import { Text } from "./ui/text"

/**
 * La barra de 56px de una página (web: page-bar.tsx): menú en el teléfono, la
 * página de arriba (si hay) y el título. A la derecha, lo que se pase.
 */
export function PageBar({
  title,
  parent,
  onOpenSidebar,
  children
}: {
  title: string
  parent?: { href: string; label: string }
  onOpenSidebar: () => void
  children?: ReactNode
}) {
  const { colors } = useTheme()
  const { width } = useWindowDimensions()
  const docked = width >= LAYOUT.md

  return (
    <View style={[styles.bar, { paddingHorizontal: docked ? 24 : 12 }]}>
      {!docked && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir menú"
          onPress={onOpenSidebar}
          style={({ pressed }) => [
            styles.menu,
            pressed && { backgroundColor: colors.muted }
          ]}
        >
          <Icon
            icon={MenuIcon}
            size={20}
            color="mutedForeground"
          />
        </Pressable>
      )}
      <View style={styles.crumbs}>
        {parent && (
          <>
            <LinkButton
              href={parent.href as Href}
              style={({ pressed }) => [
                styles.parent,
                pressed && { backgroundColor: colors.muted }
              ]}
            >
              <Text
                variant="small"
                tone="muted"
              >
                {parent.label}
              </Text>
            </LinkButton>
            <Icon
              icon={ChevronRightIcon}
              size={14}
              color="mutedForeground"
            />
          </>
        )}
        <Text
          variant="label"
          numberOfLines={1}
          style={styles.title}
        >
          {title}
        </Text>
      </View>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    height: LAYOUT.topBarHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  menu: { padding: 8, borderRadius: RADIUS.sm },
  crumbs: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  parent: { borderRadius: RADIUS.sm, paddingHorizontal: 6, paddingVertical: 4 },
  title: { flexShrink: 1 }
})
