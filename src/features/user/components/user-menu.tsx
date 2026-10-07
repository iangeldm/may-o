import { Pressable, StyleSheet, View } from "react-native"
import {
  BlocksIcon,
  BookOpenIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  PlugIcon,
  PuzzleIcon,
  SettingsIcon,
  SlidersHorizontalIcon
} from "lucide-react-native"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { RADIUS, TOUCH, ripple, sans, useCompact, useTheme } from "@/theme"
import type { Profile } from "@/types/profile"
import { signOut } from "../api/auth"
import type { SettingsTab } from "../types"

/**
 * El usuario al pie del sidebar: su círculo, nombre y el menú (abre hacia
 * arriba). En el teléfono abre Configuración, que ya tiene todo eso.
 */
export function UserMenu({
  profile,
  onOpenSettings
}: {
  profile: Profile
  onOpenSettings: (tab: SettingsTab) => void
}) {
  const { colors } = useTheme()
  const compact = useCompact()
  const name = profile.fullName || profile.email

  const account = (
    <>
      <Avatar name={name} />
      <View style={styles.texts}>
        <Text
          variant="label"
          numberOfLines={1}
        >
          {name}
        </Text>
        <Text
          variant="xs"
          tone="muted"
          numberOfLines={1}
        >
          {menuSubtitle(profile)}
        </Text>
      </View>
    </>
  )

  if (compact) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Cuenta de ${name}`}
        accessibilityHint="Abre Configuración"
        onPress={() => onOpenSettings("general")}
        android_ripple={ripple(colors.muted)}
        style={({ pressed }) => [
          styles.trigger,
          styles.compactTrigger,
          pressed && { backgroundColor: colors.muted }
        ]}
      >
        {account}
        <Icon
          icon={SettingsIcon}
          size={20}
          color="mutedForeground"
        />
      </Pressable>
    )
  }

  return (
    <Menu
      side="top"
      width="trigger"
      entries={[
        { heading: profile.email },
        {
          label: "Configuración",
          icon: SettingsIcon,
          onSelect: () => onOpenSettings("general")
        },
        {
          label: "Personalización",
          icon: SlidersHorizontalIcon,
          onSelect: () => onOpenSettings("personalization")
        },
        {
          label: "Proveedores",
          icon: BlocksIcon,
          onSelect: () => onOpenSettings("providers")
        },
        "separator",
        {
          label: "Habilidades",
          icon: BookOpenIcon,
          onSelect: () => onOpenSettings("skills")
        },
        {
          label: "Conectores",
          icon: PlugIcon,
          onSelect: () => onOpenSettings("connectors")
        },
        {
          label: "Extensiones",
          icon: PuzzleIcon,
          onSelect: () => onOpenSettings("extensions")
        },
        "separator",
        { label: "Cerrar sesión", icon: LogOutIcon, onSelect: signOut }
      ]}
      trigger={({ open, onPress }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cuenta de ${name}`}
          accessibilityState={{ expanded: open }}
          onPress={onPress}
          style={({ pressed }) => [
            styles.trigger,
            (pressed || open) && { backgroundColor: colors.muted }
          ]}
        >
          {account}
          <Icon
            icon={ChevronsUpDownIcon}
            color="mutedForeground"
          />
        </Pressable>
      )}
    />
  )
}

/** Círculo con las iniciales ("Ana María" → "AM"). */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const { colors } = useTheme()
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("")

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.foreground
        }
      ]}
    >
      <Text
        maxFontSizeMultiplier={1}
        style={{
          fontFamily: sans(600),
          fontSize: Math.round(size / 3),
          color: colors.background
        }}
      >
        {initials || "?"}
      </Text>
    </View>
  )
}

function menuSubtitle(profile: Profile): string {
  if (profile.providers.length === 0) return "Conecta un proveedor de IA"
  if (profile.username) return `@${profile.username}`
  return profile.email
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: 8
  },
  compactTrigger: { minHeight: TOUCH + 12, overflow: "hidden" },
  texts: { flex: 1, minWidth: 0 },
  avatar: {
    alignItems: "center",
    justifyContent: "center"
  }
})
