import { type ReactNode, useState } from "react"
import { Pressable, StyleSheet } from "react-native"
import {
  ArchiveIcon,
  EllipsisIcon,
  FolderInputIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  Share2Icon,
  Trash2Icon
} from "lucide-react-native"
import { ConfirmDialog, RenameDialog } from "@/components/dialogs"
import { Icon } from "@/components/ui/icon"
import { Menu, type MenuEntry } from "@/components/ui/menu"
import { SITE } from "@/config/site"
import { IS_PHONE_OS, RADIUS, useTheme } from "@/theme"
import type { ChatActions, ChatProject, ChatSummary } from "../types"
import { MoveChatDialog } from "./move-chat-dialog"
import { ShareDialog } from "./share-dialog"

/**
 * Menú "⋯" de una conversación: fijar, compartir, renombrar, mover, archivar
 * y eliminar.
 */
export function ChatMenu({
  chat,
  projects,
  actions,
  /** El fondo del botón al abrirlo (en el sidebar, el papel; en la barra, el lavado). */
  surface = "background",
  trigger
}: {
  chat: ChatSummary
  projects: ChatProject[]
  actions: ChatActions
  surface?: "background" | "muted"
  /** Otro botón en vez del "⋯" (el título de la barra en el teléfono). */
  trigger?: (props: { open: boolean; onPress: () => void }) => ReactNode
}) {
  const { colors } = useTheme()
  const { id, title } = chat
  const [dialog, setDialog] = useState<
    "rename" | "move" | "share" | "delete" | null
  >(null)
  const close = () => setDialog(null)

  const entries: MenuEntry[] = [
    {
      label: chat.pinned ? "Desfijar" : "Fijar",
      icon: chat.pinned ? PinOffIcon : PinIcon,
      onSelect: () => actions.pin(id, !chat.pinned)
    },
    {
      label: "Compartir",
      icon: Share2Icon,
      onSelect: () => setDialog("share")
    },
    {
      label: "Renombrar",
      icon: PencilIcon,
      onSelect: () => setDialog("rename")
    },
    {
      label: "Mover a proyecto",
      icon: FolderInputIcon,
      onSelect: () => setDialog("move")
    },
    {
      label: "Archivar",
      icon: ArchiveIcon,
      onSelect: () => actions.archive(id)
    },
    "separator",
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
        title={title}
        entries={entries}
        trigger={
          trigger ??
          (({ open, onPress }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Opciones de “${title}”`}
              accessibilityState={{ expanded: open }}
              onPress={onPress}
              hitSlop={IS_PHONE_OS ? 4 : 6}
              style={({ pressed }) => [
                styles.trigger,
                (pressed || open) && { backgroundColor: colors[surface] }
              ]}
            >
              <Icon
                icon={EllipsisIcon}
                color={open ? "foreground" : "mutedForeground"}
              />
            </Pressable>
          ))
        }
      />

      <MoveChatDialog
        open={dialog === "move"}
        projects={projects}
        projectId={chat.project?.id ?? null}
        onMove={(projectId) => actions.move(id, projectId)}
        onClose={close}
      />

      {dialog === "share" && (
        <ShareDialog
          chatId={id}
          title={title}
          onClose={close}
        />
      )}

      {dialog === "rename" && (
        <RenameDialog
          open
          onClose={close}
          title="Renombrar conversación"
          label="Nombre de la conversación"
          value={title}
          maxLength={SITE.limits.chat.renameLength}
          onSave={(name) => actions.rename(id, name)}
        />
      )}

      <ConfirmDialog
        open={dialog === "delete"}
        onClose={close}
        title="¿Eliminar conversación?"
        confirmLabel="Eliminar"
        onConfirm={() => actions.remove(id)}
      >
        “{title}” y sus archivos se borrarán para siempre.
      </ConfirmDialog>
    </>
  )
}

const styles = StyleSheet.create({
  trigger: {
    width: IS_PHONE_OS ? 36 : 28,
    height: IS_PHONE_OS ? 36 : 28,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  }
})
