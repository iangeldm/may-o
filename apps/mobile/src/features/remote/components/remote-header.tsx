import { StyleSheet, View } from "react-native"
import { MenuIcon } from "lucide-react-native"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { useShell } from "@/features/shell"
import { LAYOUT } from "@/theme"

/** Arriba de las pantallas de tu servidor: el menú, el título y el servidor. */
export function RemoteHeader({
  title,
  serverName
}: {
  title: string
  serverName: string
}) {
  const shell = useShell()

  return (
    <View style={styles.header}>
      <Button
        variant="ghost"
        size="icon"
        accessibilityLabel="Abrir menú"
        onPress={shell.openSidebar}
      >
        <Icon icon={MenuIcon} />
      </Button>
      <View style={styles.grow}>
        <Text
          variant="label"
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          variant="xs"
          tone="muted"
          numberOfLines={1}
        >
          {serverName}
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    height: LAYOUT.topBarHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 8
  },
  grow: { flex: 1, minWidth: 0 }
})
