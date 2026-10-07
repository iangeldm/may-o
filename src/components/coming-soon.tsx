import {
  Linking,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import { type LucideIcon, MenuIcon } from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { SITE } from "@/config/site"
import { useShell } from "@/features/shell"
import { LAYOUT, RADIUS, useTheme } from "@/theme"
import { Button } from "./ui/button"
import { Icon } from "./ui/icon"
import { Text } from "./ui/text"

/**
 * Una sección de la web que aún no está en la app: su barra de 56px, qué es
 * y el enlace para abrirla en la web mientras llega.
 */
export function ComingSoon({
  title,
  description,
  icon,
  path
}: {
  title: string
  description: string
  icon: LucideIcon
  /** La página en la web. */
  path: string
}) {
  const shell = useShell()
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const docked = width >= LAYOUT.md

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      <View style={[styles.bar, { paddingHorizontal: docked ? 24 : 12 }]}>
        {!docked && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir menú"
            onPress={shell.openSidebar}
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
        <Text variant="label">{title}</Text>
      </View>

      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: colors.sidebar }]}>
          <Icon
            icon={icon}
            size={20}
          />
        </View>
        <Text
          variant="dialogTitle"
          style={styles.center}
        >
          {title} llega pronto a la app
        </Text>
        <Text
          variant="small"
          tone="muted"
          style={[styles.center, styles.copy]}
        >
          {description} Mientras tanto, úsalo en la web: lo que hagas allí se ve
          aquí.
        </Text>
        <Button
          variant="secondary"
          onPress={() => Linking.openURL(`${SITE.site.url}${path}`)}
        >
          Abrir en la web
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  bar: {
    height: LAYOUT.topBarHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  menu: { padding: 8, borderRadius: RADIUS.sm },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
    paddingBottom: 80
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4
  },
  center: { textAlign: "center" },
  copy: { maxWidth: 420, marginBottom: 8 }
})
