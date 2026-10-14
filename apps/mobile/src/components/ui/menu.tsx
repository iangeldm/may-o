import { type ReactNode, useState } from "react"
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions
} from "react-native"
import type { LucideIcon } from "lucide-react-native"
import { haptic } from "@/libs/haptics"
import {
  OVERLAY_SHADOW,
  RADIUS,
  TOUCH,
  alpha,
  ripple,
  useCompact,
  useTheme
} from "@/theme"
import { Icon } from "./icon"
import { Sheet } from "./sheet"
import { Text } from "./text"

export type MenuEntry =
  | {
      label: string
      icon?: LucideIcon
      onSelect: () => void
      destructive?: boolean
    }
  | "separator"
  | { heading: string }

interface MenuProps {
  /** El botón que abre el menú (recibe si está abierto). */
  trigger: (props: { open: boolean; onPress: () => void }) => ReactNode
  entries: MenuEntry[]
  /** Arriba del botón (el menú de usuario) o debajo. */
  side?: "top" | "bottom"
  /** Del ancho del botón (menú de usuario) o fijo (176 = `w-44`). */
  width?: number | "trigger"
  /** Título de la hoja en el teléfono (si no, el primer `heading`). */
  title?: string
}

interface Frame {
  x: number
  y: number
  width: number
  height: number
}

/**
 * El menú desplegable de la web: flota junto a su botón, sobre todo. En el
 * teléfono es una hoja que sube desde abajo, con filas grandes.
 */
export function Menu(props: MenuProps) {
  const compact = useCompact()
  return compact ? <SheetMenu {...props} /> : <DropdownMenu {...props} />
}

function DropdownMenu({
  trigger,
  entries,
  side = "bottom",
  width = 176
}: MenuProps) {
  const { colors } = useTheme()
  const window = useWindowDimensions()
  const [anchor, setAnchor] = useState<View | null>(null)
  const [frame, setFrame] = useState<Frame | null>(null)

  function open() {
    anchor?.measureInWindow((x, y, w, h) =>
      setFrame({ x, y, width: w, height: h })
    )
  }

  const close = () => setFrame(null)
  const menuWidth = width === "trigger" ? (frame?.width ?? 176) : width
  const left = frame
    ? Math.max(8, Math.min(frame.x, window.width - menuWidth - 8))
    : 0

  return (
    <>
      <View
        ref={setAnchor}
        collapsable={false}
      >
        {trigger({ open: frame !== null, onPress: open })}
      </View>
      <Modal
        visible={frame !== null}
        transparent
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
      >
        <Pressable
          accessibilityLabel="Cerrar menú"
          style={StyleSheet.absoluteFill}
          onPress={close}
        />
        {frame && (
          <View
            accessibilityRole="menu"
            style={[
              styles.panel,
              OVERLAY_SHADOW,
              {
                left,
                width: menuWidth,
                backgroundColor: colors.popover
              },
              side === "top"
                ? { bottom: window.height - frame.y + 8 }
                : { top: frame.y + frame.height + 4 }
            ]}
          >
            {entries.map((entry, index) => {
              if (entry === "separator") {
                return (
                  <View
                    key={index}
                    style={[
                      styles.separator,
                      { backgroundColor: colors.border }
                    ]}
                  />
                )
              }
              if ("heading" in entry) {
                return (
                  <Text
                    key={index}
                    variant="small"
                    tone="muted"
                    numberOfLines={1}
                    style={styles.heading}
                  >
                    {entry.heading}
                  </Text>
                )
              }
              return (
                <Pressable
                  key={index}
                  accessibilityRole="menuitem"
                  onPress={() => {
                    close()
                    entry.onSelect()
                  }}
                  style={({ pressed }) => [
                    styles.item,
                    pressed && {
                      backgroundColor: entry.destructive
                        ? alpha(colors.destructive, 0.1)
                        : colors.muted
                    }
                  ]}
                >
                  {entry.icon && (
                    <Icon
                      icon={entry.icon}
                      color={
                        entry.destructive ? "destructive" : "mutedForeground"
                      }
                    />
                  )}
                  <Text
                    variant="small"
                    tone={entry.destructive ? "destructive" : "default"}
                    numberOfLines={1}
                  >
                    {entry.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </Modal>
    </>
  )
}

/** El menú como hoja: la acción corre cuando terminó de bajar. */
function SheetMenu({ trigger, entries, title }: MenuProps) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<(() => void) | null>(null)
  const heading = entries.find(
    (entry): entry is { heading: string } =>
      typeof entry === "object" && "heading" in entry
  )

  function choose(action: () => void) {
    haptic("select")
    setPending(() => action)
    setOpen(false)
  }

  return (
    <>
      {trigger({
        open,
        onPress: () => {
          haptic("select")
          setOpen(true)
        }
      })}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={title ?? heading?.heading}
        onClosed={() => {
          pending?.()
          setPending(null)
        }}
      >
        <View
          accessibilityRole="menu"
          style={styles.sheetList}
        >
          {entries.map((entry, index) => {
            if (entry === "separator") {
              return (
                <View
                  key={index}
                  style={[
                    styles.sheetSeparator,
                    { backgroundColor: colors.border }
                  ]}
                />
              )
            }
            // El primer encabezado ya es el título de la hoja.
            if ("heading" in entry) {
              if (!title && entry === heading) return null
              return (
                <Text
                  key={index}
                  variant="caption"
                  tone="muted"
                  style={styles.sheetHeading}
                >
                  {entry.heading}
                </Text>
              )
            }
            return (
              <Pressable
                key={index}
                accessibilityRole="menuitem"
                onPress={() => choose(entry.onSelect)}
                android_ripple={ripple(
                  entry.destructive
                    ? alpha(colors.destructive, 0.15)
                    : colors.muted
                )}
                style={({ pressed }) => [
                  styles.sheetItem,
                  pressed && {
                    backgroundColor: entry.destructive
                      ? alpha(colors.destructive, 0.1)
                      : colors.muted
                  }
                ]}
              >
                {entry.icon && (
                  <Icon
                    icon={entry.icon}
                    size={20}
                    color={entry.destructive ? "destructive" : "foreground"}
                  />
                )}
                <Text
                  tone={entry.destructive ? "destructive" : "default"}
                  numberOfLines={2}
                  style={styles.sheetLabel}
                >
                  {entry.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </Sheet>
    </>
  )
}

const styles = StyleSheet.create({
  sheetList: { marginHorizontal: -12 },
  sheetItem: {
    minHeight: TOUCH + 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.lg,
    overflow: "hidden"
  },
  sheetLabel: { flex: 1 },
  sheetSeparator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 8,
    marginHorizontal: 12
  },
  sheetHeading: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  panel: {
    position: "absolute",
    borderRadius: RADIUS.xl,
    padding: 4
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    marginHorizontal: -4
  },
  heading: { paddingHorizontal: 8, paddingVertical: 6 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 8,
    borderRadius: RADIUS.lg
  }
})
