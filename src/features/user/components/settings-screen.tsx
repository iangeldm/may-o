import { useState } from "react"
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native"
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LogOutIcon,
  XIcon
} from "lucide-react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { haptic } from "@/libs/haptics"
import {
  RADIUS,
  TOUCH,
  alpha,
  ripple,
  useReducedMotion,
  useTheme
} from "@/theme"
import type { Profile } from "@/types/profile"
import { signOut } from "../api/auth"
import type { SettingsTab } from "../types"
import {
  GROUPS,
  MARKETPLACE,
  SettingsContent,
  type SettingsDialogProps,
  TABS
} from "./settings-dialog"
import { Avatar } from "./user-menu"

/*
 * Configuración en el teléfono: una pantalla completa, como los Ajustes del
 * sistema. Arriba tu cuenta, abajo las secciones en grupos; cada una se abre
 * con su botón de volver. "Atrás" en Android vuelve a la lista y, desde la
 * lista, cierra.
 */

export function SettingsScreen({
  tab,
  onTabChange,
  wide: _wide,
  ...rest
}: SettingsDialogProps) {
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const reduced = useReducedMotion()
  // Desde el menú de la cuenta se llega a la lista; desde un atajo
  // ("Conectar proveedor", "Administrar habilidades"), directo a la sección.
  const [atList, setAtList] = useState(tab === "general")
  const current = [...TABS, ...MARKETPLACE].find((item) => item.value === tab)

  const close = () => onTabChange(null)
  const back = () => (atList ? close() : setAtList(true))

  function open(value: SettingsTab) {
    haptic("select")
    onTabChange(value)
    setAtList(false)
  }

  return (
    <Modal
      visible
      animationType={reduced ? "fade" : "slide"}
      presentationStyle="fullScreen"
      onRequestClose={back}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View
        style={[
          styles.screen,
          { backgroundColor: colors.background, paddingTop: insets.top }
        ]}
      >
        {atList || !current ? (
          <SettingsList
            profile={rest.profile}
            onOpen={open}
            onClose={close}
            bottomInset={insets.bottom}
          />
        ) : (
          <>
            <View style={styles.bar}>
              <BackButton onPress={() => setAtList(true)} />
              <Text
                variant="label"
                numberOfLines={1}
                style={styles.barTitle}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                {current.label}
              </Text>
              <View style={styles.barSpacer} />
            </View>
            <ScrollView
              contentContainerStyle={[
                styles.sectionContent,
                { paddingBottom: 32 + insets.bottom }
              ]}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.sectionHead}>
                <Text
                  variant="screenTitle"
                  accessibilityRole="header"
                >
                  {current.label}
                </Text>
                <Text tone="muted">{current.description}</Text>
              </View>
              <SettingsContent
                key={current.value}
                tab={current.value}
                onTabChange={(next) => (next ? open(next) : close())}
                {...rest}
              />
            </ScrollView>
          </>
        )}
      </View>
      {/* El fondo del borde inferior en Android (borde a borde). */}
      <View
        style={[
          styles.bottomInset,
          { height: insets.bottom, backgroundColor: colors.background }
        ]}
      />
    </Modal>
  )
}

/** La lista: tu cuenta, los grupos de secciones y cerrar sesión. */
function SettingsList({
  profile,
  onOpen,
  onClose,
  bottomInset
}: {
  profile: Profile
  onOpen: (tab: SettingsTab) => void
  onClose: () => void
  bottomInset: number
}) {
  const { colors } = useTheme()
  const name = profile.fullName || profile.email

  return (
    <>
      <View style={styles.bar}>
        <View style={styles.barSpacer} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar Configuración"
          onPress={onClose}
          android_ripple={ripple(colors.muted, true)}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && { backgroundColor: colors.muted }
          ]}
        >
          <Icon
            icon={XIcon}
            size={22}
          />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: 32 + bottomInset }
        ]}
      >
        <Text
          variant="screenTitle"
          accessibilityRole="header"
          style={styles.listTitle}
        >
          Configuración
        </Text>

        <View
          accessible
          accessibilityLabel={`${name}, ${profile.email}`}
          style={[styles.account, { backgroundColor: colors.sidebar }]}
        >
          <Avatar
            name={name}
            size={48}
          />
          <View style={styles.flex}>
            <Text
              variant="label"
              numberOfLines={1}
            >
              {name}
            </Text>
            <Text
              variant="small"
              tone="muted"
              numberOfLines={1}
            >
              {profile.username ? `@${profile.username}` : profile.email}
            </Text>
          </View>
        </View>

        {GROUPS.map((group) => (
          <View
            key={group.title}
            style={styles.group}
          >
            <Text
              variant="caption"
              tone="muted"
              accessibilityRole="header"
              style={styles.groupTitle}
            >
              {group.title}
            </Text>
            <View style={[styles.card, { backgroundColor: colors.sidebar }]}>
              {group.tabs.map((item, index) => (
                <View key={item.value}>
                  {index > 0 && (
                    <View
                      style={[
                        styles.divider,
                        { backgroundColor: colors.border }
                      ]}
                    />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityHint={item.description}
                    onPress={() => onOpen(item.value)}
                    android_ripple={ripple(colors.muted)}
                    style={({ pressed }) => [
                      styles.row,
                      pressed &&
                        Platform.OS === "ios" && {
                          backgroundColor: colors.muted
                        }
                    ]}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        { backgroundColor: colors.background }
                      ]}
                    >
                      <Icon
                        icon={item.icon}
                        size={18}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text>{item.label}</Text>
                      <Text
                        variant="small"
                        tone="muted"
                        numberOfLines={1}
                      >
                        {item.description}
                      </Text>
                    </View>
                    <Icon
                      icon={ChevronRightIcon}
                      size={18}
                      color="mutedForeground"
                    />
                  </Pressable>
                </View>
              ))}
            </View>
          </View>
        ))}

        <View style={[styles.card, { backgroundColor: colors.sidebar }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              haptic("warning")
              signOut()
            }}
            android_ripple={ripple(alpha(colors.destructive, 0.15))}
            style={({ pressed }) => [
              styles.row,
              pressed &&
                Platform.OS === "ios" && {
                  backgroundColor: alpha(colors.destructive, 0.1)
                }
            ]}
          >
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: alpha(colors.destructive, 0.1) }
              ]}
            >
              <Icon
                icon={LogOutIcon}
                size={18}
                color="destructive"
              />
            </View>
            <Text
              tone="destructive"
              style={styles.flex}
            >
              Cerrar sesión
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </>
  )
}

/** Volver a la lista: chevrón y "Configuración" en iOS, flecha en Android. */
function BackButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme()
  const ios = Platform.OS === "ios"

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Volver a Configuración"
      onPress={onPress}
      hitSlop={8}
      android_ripple={ripple(colors.muted, true)}
      style={({ pressed }) => [
        ios ? styles.backIos : styles.iconButton,
        pressed && ios && { opacity: 0.5 }
      ]}
    >
      <Icon
        icon={ios ? ChevronLeftIcon : ArrowLeftIcon}
        size={ios ? 26 : 22}
      />
      {ios && <Text>Configuración</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  bar: {
    minHeight: TOUCH + 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8
  },
  barTitle: { flexShrink: 1, textAlign: "center" },
  barSpacer: { width: TOUCH },
  iconButton: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: TOUCH / 2,
    alignItems: "center",
    justifyContent: "center"
  },
  backIos: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    marginLeft: -4
  },
  listContent: { gap: 24, paddingHorizontal: 16 },
  listTitle: { paddingHorizontal: 4 },
  account: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: RADIUS.xl,
    padding: 14
  },
  group: { gap: 8 },
  groupTitle: { paddingHorizontal: 4, textTransform: "none" },
  card: { borderRadius: RADIUS.xl, overflow: "hidden" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 62 },
  row: {
    minHeight: TOUCH + 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  sectionContent: { gap: 24, paddingHorizontal: 20, paddingTop: 4 },
  sectionHead: { gap: 6 },
  bottomInset: { position: "absolute", left: 0, right: 0, bottom: 0 }
})
