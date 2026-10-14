import { type ReactNode, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View
} from "react-native"
import * as DocumentPicker from "expo-document-picker"
import {
  BrainIcon,
  CheckIcon,
  CircleAlertIcon,
  FileTextIcon,
  PencilIcon,
  PlusIcon,
  UploadIcon,
  XIcon
} from "lucide-react-native"
import { DialogButton } from "@/components/dialogs"
import { FormMessage } from "@/components/form"
import { Icon } from "@/components/ui/icon"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { setProjectSkills } from "@/features/skills/api/skills"
import type { Skill } from "@/features/skills/types"
import { formatBytes, formatRelativeDate } from "@/libs/format"
import { FONTS, RADIUS, alpha, sans, useTheme } from "@/theme"
import type { ActionResult } from "@/types/action-result"
import {
  deleteProjectFile,
  getProjectFiles,
  updateProject,
  updateProjectMemory,
  uploadProjectFile
} from "../api/projects"
import type { ProjectFile } from "../types"

/*
 * Las tarjetas del panel del proyecto (web: components/detail/*-card.tsx):
 * instrucciones, documentos, skills y memoria, en el papel sobre el estante.
 */

/** Una tarjeta del panel: título, detalle a la derecha y contenido. */
function PanelCard({
  title,
  aside,
  children
}: {
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <View style={styles.cardHead}>
        <Text variant="label">{title}</Text>
        {aside}
      </View>
      <View style={styles.cardBody}>{children}</View>
    </View>
  )
}

function SmallButton({
  label,
  icon,
  onPress
}: {
  label: string
  icon: typeof PencilIcon
  onPress: () => void
}) {
  const { colors } = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallButton,
        pressed && { backgroundColor: colors.muted }
      ]}
    >
      <Icon
        icon={icon}
        size={14}
        color="mutedForeground"
      />
    </Pressable>
  )
}

/** Un texto largo que se edita en el lugar (instrucciones y memoria). */
function EditBox({
  initial,
  label,
  placeholder,
  maxLength,
  mono = false,
  hint,
  onSave,
  onCancel
}: {
  initial: string
  label: string
  placeholder?: string
  maxLength: number
  mono?: boolean
  hint?: string
  onSave: (value: string) => Promise<ActionResult>
  onCancel: () => void
}) {
  const { colors } = useTheme()
  const [value, setValue] = useState(initial)
  const [result, setResult] = useState<ActionResult>({})
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    const next = await onSave(value)
    setBusy(false)
    setResult(next)
  }

  return (
    <View style={styles.edit}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={setValue}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedForeground}
        maxLength={maxLength}
        multiline
        autoFocus
        style={[
          styles.textarea,
          {
            backgroundColor: colors.sidebar,
            color: colors.foreground,
            fontFamily: mono ? FONTS.mono : FONTS.regular,
            fontSize: mono ? 12 : 14
          }
        ]}
      />
      {hint ? (
        <Text
          variant="xs"
          tone="muted"
        >
          {hint}
        </Text>
      ) : null}
      <FormMessage result={result} />
      <View style={styles.buttons}>
        <DialogButton onPress={onCancel}>Cancelar</DialogButton>
        <DialogButton
          tone="primary"
          disabled={busy}
          onPress={save}
        >
          Guardar
        </DialogButton>
      </View>
    </View>
  )
}

/** Instrucciones del proyecto: se leen aquí y se editan en el mismo lugar. */
export function InstructionsCard({
  projectId,
  instructions,
  onSaved
}: {
  projectId: string
  instructions: string
  onSaved: (instructions: string) => void
}) {
  const [editing, setEditing] = useState(false)

  return (
    <PanelCard
      title="Instrucciones"
      aside={
        !editing && (
          <SmallButton
            label="Editar instrucciones"
            icon={PencilIcon}
            onPress={() => setEditing(true)}
          />
        )
      }
    >
      {editing ? (
        <EditBox
          initial={instructions}
          label="Instrucciones del proyecto"
          placeholder="Ej: Responde como tutor de cálculo, con ejemplos paso a paso."
          maxLength={SITE.limits.projects.instructionsLength}
          onCancel={() => setEditing(false)}
          onSave={async (value) => {
            const result = await updateProject(projectId, {
              instructions: value
            })
            if (!result.error) {
              onSaved(value.trim())
              setEditing(false)
            }
            return result
          }}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setEditing(true)}
        >
          <Text
            variant="small"
            tone="muted"
            numberOfLines={6}
          >
            {instructions ||
              `Dile a ${SITE.brand.name} cómo trabajar en este proyecto: tono, formato, reglas…`}
          </Text>
        </Pressable>
      )}
    </PanelCard>
  )
}

// Cada cuánto se pregunta por los documentos que se están leyendo.
const POLL_MS = 2000

/** Documentos: subirlos (se leen en la web) y quitarlos. */
export function FilesCard({
  projectId,
  initialFiles
}: {
  projectId: string
  initialFiles: ProjectFile[]
}) {
  const { colors } = useTheme()
  const [files, setFiles] = useState(initialFiles)
  const [uploading, setUploading] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const { filesPerProject, fileSizeMb } = SITE.limits.projects
  const reading = files.some((file) => file.status === "processing")

  // Mientras alguno se lee, vuelve a preguntar su estado.
  useEffect(() => {
    if (!reading) return
    const timer = setInterval(async () => {
      setFiles(await getProjectFiles(projectId))
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [projectId, reading])

  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true
    })
    if (result.canceled) return

    setErrors([])
    for (const asset of result.assets) {
      setUploading((current) => [...current, asset.name])
      const { error } = await uploadProjectFile(projectId, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? "application/octet-stream",
        size: asset.size ?? 0,
        file: asset.file
      })
      if (error) setErrors((current) => [...current, error])
      setUploading((current) => current.filter((name) => name !== asset.name))
    }
    setFiles(await getProjectFiles(projectId))
  }

  async function remove(fileId: string) {
    const { error } = await deleteProjectFile(fileId)
    if (error) return setErrors([error])
    setFiles((current) => current.filter((file) => file.id !== fileId))
  }

  return (
    <PanelCard
      title="Documentos"
      aside={
        <SmallButton
          label="Subir documentos"
          icon={PlusIcon}
          onPress={pick}
        />
      }
    >
      {files.length === 0 && uploading.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={pick}
          style={[styles.dropzone, { backgroundColor: colors.sidebar }]}
        >
          <Icon
            icon={UploadIcon}
            size={20}
            color="mutedForeground"
          />
          <Text
            variant="small"
            tone="muted"
            style={styles.center}
          >
            Sube PDF, Markdown, CSV o código.{"\n"}Hasta {filesPerProject}{" "}
            archivos de {fileSizeMb} MB.
          </Text>
        </Pressable>
      ) : (
        <View style={styles.list}>
          {files.map((file) => (
            <View
              key={file.id}
              style={styles.fileRow}
            >
              {file.status === "processing" ? (
                <ActivityIndicator
                  size="small"
                  color={colors.mutedForeground}
                />
              ) : (
                <Icon
                  icon={
                    file.status === "error" ? CircleAlertIcon : FileTextIcon
                  }
                  color={
                    file.status === "error" ? "destructive" : "mutedForeground"
                  }
                />
              )}
              <Text
                variant="small"
                numberOfLines={1}
                style={styles.flex}
              >
                {file.name}
              </Text>
              <Text
                variant="xs"
                tone={file.status === "error" ? "destructive" : "muted"}
              >
                {fileDetail(file)}
              </Text>
              <SmallButton
                label={`Quitar ${file.name}`}
                icon={XIcon}
                onPress={() => remove(file.id)}
              />
            </View>
          ))}
          {uploading.map((name) => (
            <View
              key={name}
              style={styles.fileRow}
            >
              <ActivityIndicator
                size="small"
                color={colors.mutedForeground}
              />
              <Text
                variant="small"
                tone="muted"
                numberOfLines={1}
                style={styles.flex}
              >
                {name}
              </Text>
              <Text
                variant="xs"
                tone="muted"
              >
                Subiendo…
              </Text>
            </View>
          ))}
        </View>
      )}

      {errors.map((error) => (
        <View
          key={error}
          accessibilityRole="alert"
          style={[
            styles.error,
            { backgroundColor: alpha(colors.destructive, 0.1) }
          ]}
        >
          <Icon
            icon={CircleAlertIcon}
            size={14}
            color="destructive"
          />
          <Text
            variant="caption"
            tone="destructive"
            style={styles.flex}
          >
            {error}
          </Text>
        </View>
      ))}
    </PanelCard>
  )
}

function fileDetail(file: ProjectFile): string {
  if (file.status === "processing") return "Leyendo…"
  if (file.status === "error") return "No se pudo leer"
  return formatBytes(file.size)
}

/**
 * Las marcadas están disponibles en el proyecto aunque estén apagadas en
 * general. Guarda al tocar.
 */
export function SkillsCard({
  projectId,
  skills,
  initialSelected,
  onManage
}: {
  projectId: string
  skills: Skill[]
  initialSelected: string[]
  onManage: () => void
}) {
  const { colors } = useTheme()
  const [selected, setSelected] = useState(initialSelected)
  const [error, setError] = useState("")

  async function toggle(skillId: string) {
    const before = selected
    const next = selected.includes(skillId)
      ? selected.filter((id) => id !== skillId)
      : [...selected, skillId]
    setSelected(next)
    const result = await setProjectSkills(projectId, next)
    if (result.error) {
      setSelected(before)
      setError(result.error)
    } else {
      setError("")
    }
  }

  return (
    <PanelCard
      title="Skills"
      aside={
        <Pressable
          accessibilityRole="button"
          onPress={onManage}
        >
          <Text
            variant="xs"
            tone="muted"
          >
            Administrar
          </Text>
        </Pressable>
      }
    >
      {skills.length === 0 ? (
        <Text
          variant="small"
          tone="muted"
        >
          Las skills vienen de tus extensiones.{" "}
          <Text
            variant="label"
            style={styles.underline}
            onPress={onManage}
          >
            Crea o instala una
          </Text>{" "}
          y elígelas aquí.
        </Text>
      ) : (
        <View style={styles.list}>
          {skills.map((skill) => {
            const on = selected.includes(skill.id)
            return (
              <Pressable
                key={skill.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => toggle(skill.id)}
                style={({ pressed }) => [
                  styles.fileRow,
                  pressed && { backgroundColor: colors.muted }
                ]}
              >
                <View
                  style={[
                    styles.check,
                    {
                      backgroundColor: on
                        ? colors.foreground
                        : alpha(colors.mutedForeground, 0.2)
                    }
                  ]}
                >
                  {on && (
                    <Icon
                      icon={CheckIcon}
                      size={12}
                      color="background"
                    />
                  )}
                </View>
                <Text
                  variant="small"
                  numberOfLines={1}
                  style={styles.flex}
                >
                  {skill.name}
                </Text>
                {skill.command && (
                  <Text
                    variant="code"
                    style={{ color: colors.mutedForeground, fontSize: 12 }}
                  >
                    /{skill.command}
                  </Text>
                )}
              </Pressable>
            )
          })}
        </View>
      )}
      {error ? (
        <Text
          variant="xs"
          tone="destructive"
        >
          {error}
        </Text>
      ) : null}
    </PanelCard>
  )
}

/** Se escribe sola al conversar y se puede corregir a mano. */
export function MemoryCard({
  projectId,
  memory,
  updatedAt,
  onSaved
}: {
  projectId: string
  memory: string
  updatedAt: string | null
  onSaved: (memory: string) => void
}) {
  const { colors } = useTheme()
  const [editing, setEditing] = useState(false)

  return (
    <PanelCard
      title="Memoria"
      aside={
        !editing &&
        memory !== "" && (
          <SmallButton
            label="Editar memoria"
            icon={PencilIcon}
            onPress={() => setEditing(true)}
          />
        )
      }
    >
      {editing && (
        <EditBox
          initial={memory}
          label="Memoria del proyecto"
          maxLength={SITE.limits.projects.memoryChars}
          mono
          hint={`Déjala vacía para que ${SITE.brand.name} olvide todo lo del proyecto.`}
          onCancel={() => setEditing(false)}
          onSave={async (value) => {
            const result = await updateProjectMemory(projectId, value)
            if (!result.error) {
              onSaved(value.trim())
              setEditing(false)
            }
            return result
          }}
        />
      )}

      {!editing && memory !== "" && (
        <>
          <Text
            variant="small"
            tone="muted"
            numberOfLines={10}
          >
            {memory}
          </Text>
          {updatedAt && (
            <Text
              variant="xs"
              tone="muted"
              style={styles.updated}
            >
              Actualizada {formatRelativeDate(updatedAt)}
            </Text>
          )}
        </>
      )}

      {!editing && memory === "" && (
        <View style={[styles.memoryEmpty, { backgroundColor: colors.sidebar }]}>
          <Icon
            icon={BrainIcon}
            color="mutedForeground"
          />
          <Text
            variant="small"
            tone="muted"
            style={styles.flex}
          >
            Cuando converses aquí, {SITE.brand.name} anotará decisiones, datos y
            pendientes para tenerlos presentes en todos los chats del proyecto.
          </Text>
        </View>
      )}
    </PanelCard>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: "center" },
  card: { borderRadius: RADIUS["2xl"], padding: 16 },
  cardHead: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  cardBody: { marginTop: 8, gap: 8 },
  smallButton: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  edit: { gap: 12 },
  textarea: {
    minHeight: 160,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    lineHeight: 22,
    textAlignVertical: "top"
  },
  buttons: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  dropzone: {
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.xl,
    paddingHorizontal: 16,
    paddingVertical: 24
  },
  list: { gap: 2 },
  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 8,
    paddingVertical: 6
  },
  error: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  check: {
    width: 16,
    height: 16,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center"
  },
  underline: { textDecorationLine: "underline", fontFamily: sans(500) },
  updated: { marginTop: 4 },
  memoryEmpty: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: RADIUS.xl,
    padding: 12
  }
})
