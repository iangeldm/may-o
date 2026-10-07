import { useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { CheckIcon, FolderIcon, FolderMinusIcon } from "lucide-react-native"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { RADIUS, useTheme } from "@/theme"
import type { ChatProject } from "../types"

interface MoveChatDialogProps {
  open: boolean
  projects: ChatProject[]
  /** El proyecto donde está ahora (`null` = fuera de proyectos). */
  projectId: string | null
  /** Mueve la conversación; devuelve el error. */
  onMove: (projectId: string | null) => Promise<string | undefined>
  onClose: () => void
}

export function MoveChatDialog({
  open,
  projects,
  projectId,
  onMove,
  onClose
}: MoveChatDialogProps) {
  const { colors } = useTheme()
  const [error, setError] = useState("")
  const [moving, setMoving] = useState(false)

  async function move(target: string | null) {
    setMoving(true)
    const failure = await onMove(target)
    setMoving(false)
    if (failure) return setError(failure)
    setError("")
    onClose()
  }

  const rowStyle = ({ pressed }: { pressed: boolean }) => [
    styles.row,
    pressed && { backgroundColor: colors.muted },
    moving && { opacity: 0.6 }
  ]

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Mover a proyecto"
      description="La conversación usará las instrucciones, los documentos y la memoria del proyecto."
      maxWidth={384}
    >
      <View style={styles.list}>
        {projects.map((project) => (
          <Pressable
            key={project.id}
            accessibilityRole="button"
            disabled={moving}
            onPress={() => move(project.id)}
            style={rowStyle}
          >
            <Icon
              icon={FolderIcon}
              color="mutedForeground"
            />
            <Text
              variant="small"
              numberOfLines={1}
              style={styles.name}
            >
              {project.name}
            </Text>
            {project.id === projectId && <Icon icon={CheckIcon} />}
          </Pressable>
        ))}
        {projectId && (
          <Pressable
            accessibilityRole="button"
            disabled={moving}
            onPress={() => move(null)}
            style={rowStyle}
          >
            <Icon
              icon={FolderMinusIcon}
              color="mutedForeground"
            />
            <Text
              variant="small"
              tone="muted"
            >
              Sacar del proyecto
            </Text>
          </Pressable>
        )}
      </View>

      {projects.length === 0 && (
        <Text
          variant="small"
          tone="muted"
        >
          Aún no tienes proyectos.
        </Text>
      )}
      {error ? (
        <Text
          variant="small"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </Dialog>
  )
}

const styles = StyleSheet.create({
  list: { gap: 2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  name: { flex: 1 }
})
