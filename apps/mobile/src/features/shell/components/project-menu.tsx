import { useState } from "react"
import { Pressable, StyleSheet } from "react-native"
import { EllipsisIcon, PencilIcon, Trash2Icon } from "lucide-react-native"
import { ConfirmDialog, RenameDialog } from "@/components/dialogs"
import { Icon } from "@/components/ui/icon"
import { Menu, type MenuEntry } from "@/components/ui/menu"
import { SITE } from "@/config/site"
import { IS_PHONE_OS, RADIUS, useTheme } from "@/theme"

/** Menú "⋯" de un proyecto en el sidebar: renombrar y eliminar. */
export function ProjectMenu({
  name,
  onRename,
  onDelete
}: {
  name: string
  onRename: (name: string) => Promise<string | undefined>
  onDelete: () => Promise<string | undefined>
}) {
  const { colors } = useTheme()
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null)
  const close = () => setDialog(null)

  const entries: MenuEntry[] = [
    {
      label: "Renombrar",
      icon: PencilIcon,
      onSelect: () => setDialog("rename")
    },
    {
      label: "Eliminar",
      icon: Trash2Icon,
      destructive: true,
      onSelect: () => setDialog("delete")
    }
  ]

  return (
    <>
      <Menu
        title={name}
        entries={entries}
        trigger={({ open, onPress }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Opciones del proyecto “${name}”`}
            accessibilityState={{ expanded: open }}
            onPress={onPress}
            hitSlop={6}
            style={({ pressed }) => [
              styles.trigger,
              (pressed || open) && { backgroundColor: colors.background }
            ]}
          >
            <Icon
              icon={EllipsisIcon}
              size={14}
              color={open ? "foreground" : "mutedForeground"}
            />
          </Pressable>
        )}
      />

      {dialog === "rename" && (
        <RenameDialog
          open
          onClose={close}
          title="Renombrar proyecto"
          label="Nombre del proyecto"
          value={name}
          maxLength={SITE.limits.projects.nameLength}
          onSave={onRename}
        />
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onClose={close}
        title="¿Eliminar proyecto?"
        confirmLabel="Eliminar"
        onConfirm={onDelete}
      >
        “{name}”, sus documentos y su memoria se borrarán para siempre. Sus
        conversaciones se conservan fuera del proyecto.
      </ConfirmDialog>
    </>
  )
}

const styles = StyleSheet.create({
  trigger: {
    width: IS_PHONE_OS ? 32 : 24,
    height: IS_PHONE_OS ? 32 : 24,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  }
})
