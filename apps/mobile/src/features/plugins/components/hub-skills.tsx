import { useCallback, useEffect, useState } from "react"
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native"
import {
  ExternalLinkIcon,
  GitBranchIcon,
  SearchIcon
} from "lucide-react-native"
import { ConfirmDialog, DialogButton } from "@/components/dialogs"
import { StatusPill, type StatusTone } from "@/components/status-pill"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import {
  browseHubSkills,
  getHubSkills,
  installHubSkill,
  removeHubSkill,
  reviewHubSkill
} from "@/features/skills/api/skills"
import type {
  HubCandidateRow,
  HubReview,
  HubSkillRow,
  HubVerdict
} from "@/features/skills/types"
import { haptic } from "@/libs/haptics"
import { RADIUS, TOUCH, sans, useTheme } from "@/theme"
import { CardGrid } from "./cards"

const VERDICT: Record<HubVerdict, StatusTone> = {
  segura: "success",
  precaución: "warning",
  peligrosa: "danger"
}

/**
 * Skills Hub (web: plugins/components/views/hub-skills.tsx): skills del
 * formato de agentskills.io desde GitHub o una URL. May-O Server las baja y
 * las revisa antes de instalar, y quedan en tu cuenta con su commit anotado.
 * `onChanged` recarga «Mis skills» al instalar o quitar.
 */
export function HubSkills({ onChanged }: { onChanged: () => void }) {
  const { colors } = useTheme()
  const { installed, refresh } = useHubSkills()
  const [source, setSource] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [found, setFound] = useState<HubCandidateRow[] | null>(null)
  const [review, setReview] = useState<HubReview | null>(null)
  const [removing, setRemoving] = useState<HubSkillRow | null>(null)

  function changed() {
    refresh()
    onChanged()
  }

  async function search() {
    if (!source.trim() || busy) return
    setBusy(true)
    setError("")
    setNotice("")
    setFound(null)
    const result = await browseHubSkills(source.trim())
    setBusy(false)
    if (result.error) return setError(result.error)
    const list = result.found ?? []
    // Una sola skill: directo a revisarla.
    if (list.length === 1) return void open(list[0].source)
    setFound(list)
  }

  async function open(target: string) {
    setBusy(true)
    setError("")
    setNotice("")
    const result = await reviewHubSkill(target)
    setBusy(false)
    if (result.error) return setError(result.error)
    setReview(result.review ?? null)
  }

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <View style={styles.row}>
          <Icon
            icon={GitBranchIcon}
            size={16}
          />
          <Text variant="label">Desde GitHub</Text>
        </View>
        <Text
          variant="small"
          tone="muted"
        >
          Skills del formato de agentskills.io (una carpeta con SKILL.md). Se
          revisan antes de instalar y quedan en tu cuenta para el chat. Los
          scripts no se bajan: aquí no se ejecutan.
        </Text>
      </View>

      <View style={[styles.shelf, { backgroundColor: colors.sidebar }]}>
        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: colors.background }]}>
            <Icon
              icon={SearchIcon}
              size={16}
              color="mutedForeground"
            />
            <TextInput
              accessibilityLabel="Fuente de la skill"
              value={source}
              onChangeText={setSource}
              onSubmitEditing={search}
              placeholder="dueño/repo, dueño/repo/ruta o URL"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.foreground }]}
            />
          </View>
          <Button
            onPress={search}
            loading={busy}
            disabled={busy || !source.trim()}
          >
            Buscar
          </Button>
        </View>

        {error ? (
          <Text
            variant="small"
            tone="destructive"
            accessibilityRole="alert"
          >
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Text
            variant="small"
            tone="success"
          >
            {notice}
          </Text>
        ) : null}

        {found && found.length === 0 && (
          <Text
            variant="small"
            tone="muted"
          >
            No hay skills (carpetas con SKILL.md) en esa fuente.
          </Text>
        )}
        {found?.map((candidate) => (
          <View
            key={candidate.source}
            style={[styles.candidate, { backgroundColor: colors.background }]}
          >
            <View style={styles.grow}>
              <Text variant="label">{candidate.name}</Text>
              <Text
                variant="xs"
                tone="muted"
                numberOfLines={1}
              >
                {candidate.source}
              </Text>
            </View>
            <DialogButton
              disabled={busy}
              onPress={() => open(candidate.source)}
            >
              Revisar
            </DialogButton>
          </View>
        ))}
      </View>

      {installed.length > 0 && (
        <CardGrid>
          {installed.map((skill) => (
            <InstalledCard
              key={skill.id}
              skill={skill}
              busy={busy}
              onUpdate={() => open(skill.ref)}
              onRemove={() => setRemoving(skill)}
            />
          ))}
        </CardGrid>
      )}

      <ReviewDialog
        review={review}
        onClose={() => setReview(null)}
        onInstalled={(message) => {
          setReview(null)
          setFound(null)
          setNotice(message)
          changed()
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={`¿Quitar «${removing?.name}»?`}
        confirmLabel="Quitar"
        onConfirm={async () => {
          const result = await removeHubSkill(removing?.id ?? "")
          if (result.error) return result.error
          setRemoving(null)
          changed()
        }}
      >
        Deja de estar disponible en el chat y en tus proyectos. Puedes volver a
        instalarla cuando quieras.
      </ConfirmDialog>
    </View>
  )
}

/** Las instaladas, recargables después de instalar o quitar. */
function useHubSkills() {
  const [installed, setInstalled] = useState<HubSkillRow[]>([])
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    getHubSkills().then((rows) => {
      if (!cancelled) setInstalled(rows)
    })
    return () => {
      cancelled = true
    }
  }, [version])

  const refresh = useCallback(() => setVersion((value) => value + 1), [])
  return { installed, refresh }
}

function InstalledCard({
  skill,
  busy,
  onUpdate,
  onRemove
}: {
  skill: HubSkillRow
  busy: boolean
  onUpdate: () => void
  onRemove: () => void
}) {
  const { colors } = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: colors.background }]}>
      <Text
        variant="label"
        numberOfLines={1}
      >
        {skill.name}
      </Text>
      <SourceLink
        url={skill.url}
        label={[
          skill.ref,
          skill.commit && `@${skill.commit.slice(0, 7)}`,
          skill.license && `· ${skill.license}`
        ]
          .filter(Boolean)
          .join(" ")}
      />
      <View style={styles.cardFooter}>
        <StatusPill tone={VERDICT[skill.verdict]}>
          {`Revisión: ${skill.verdict}`}
        </StatusPill>
        <View style={styles.row}>
          <DialogButton
            disabled={busy}
            onPress={onUpdate}
          >
            Actualizar
          </DialogButton>
          <DialogButton onPress={onRemove}>Quitar</DialogButton>
        </View>
      </View>
    </View>
  )
}

function ReviewDialog({
  review,
  onClose,
  onInstalled
}: {
  review: HubReview | null
  onClose: () => void
  onInstalled: (message: string) => void
}) {
  const { colors } = useTheme()
  const [accept, setAccept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  function close() {
    setAccept(false)
    setError("")
    onClose()
  }

  async function install() {
    if (!review) return
    setBusy(true)
    setError("")
    const result = await installHubSkill(review, accept)
    setBusy(false)
    if (result.error) return setError(result.error)
    haptic("success")
    setAccept(false)
    onInstalled(result.message ?? "")
  }

  const blocked =
    !review ||
    review.verdict === "peligrosa" ||
    review.existing === "propia" ||
    review.upToDate ||
    (review.verdict === "precaución" && !accept)

  return (
    <Dialog
      open={review !== null}
      onClose={close}
      title={review?.name ?? ""}
      description={review ? review.description || "Sin descripción." : ""}
      footer={
        <>
          <DialogButton onPress={close}>Cancelar</DialogButton>
          <DialogButton
            tone="primary"
            disabled={blocked || busy}
            onPress={install}
          >
            {busy
              ? "Instalando…"
              : review?.existing === "hub"
                ? "Actualizar"
                : "Instalar"}
          </DialogButton>
        </>
      }
    >
      {review && (
        <View style={styles.review}>
          <View style={styles.row}>
            <StatusPill tone={VERDICT[review.verdict]}>
              {review.verdict}
            </StatusPill>
          </View>
          <SourceLink
            url={review.url}
            label={[
              review.ref,
              review.commit && `@${review.commit.slice(0, 7)}`,
              review.license && `· ${review.license}`
            ]
              .filter(Boolean)
              .join(" ")}
          />

          {review.findings.map((finding, index) => (
            <Text
              key={index}
              variant="small"
              tone={
                finding.level === "peligrosa"
                  ? "destructive"
                  : finding.level === "precaución"
                    ? "warning"
                    : "muted"
              }
            >
              {`${finding.file} · ${finding.message}`}
            </Text>
          ))}

          <View>
            <Text variant="label">
              {review.files.length === 1
                ? "1 archivo"
                : `${review.files.length} archivos`}
            </Text>
            <Text
              variant="code"
              tone="muted"
            >
              {review.files.join(" · ")}
            </Text>
            {review.skipped.length > 0 && (
              <Text
                variant="xs"
                tone="muted"
              >
                {`No se bajan: ${review.skipped
                  .map((item) => `${item.path} (${item.reason})`)
                  .join(", ")}`}
              </Text>
            )}
          </View>

          {review.changes && !review.upToDate && (
            <Text
              variant="small"
              tone="muted"
            >
              {`Cambios desde la versión instalada: ${
                [
                  ...review.changes.added.map((file) => `+${file}`),
                  ...review.changes.changed.map((file) => `~${file}`),
                  ...review.changes.removed.map((file) => `−${file}`)
                ].join(", ") || "ninguno en los archivos"
              }`}
            </Text>
          )}

          <Notice review={review} />

          {review.verdict === "precaución" && !review.upToDate && (
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: accept }}
              onPress={() => setAccept((value) => !value)}
              style={[styles.accept, { borderColor: colors.border }]}
            >
              <Text
                variant="small"
                style={styles.grow}
              >
                Leí lo que marca la revisión y la quiero instalar igual.
              </Text>
              <Switch on={accept} />
            </Pressable>
          )}

          {error ? (
            <Text
              variant="small"
              tone="destructive"
              accessibilityRole="alert"
            >
              {error}
            </Text>
          ) : null}
        </View>
      )}
    </Dialog>
  )
}

/** La fuente (repo, commit, licencia), que abre su página. */
function SourceLink({ url, label }: { url: string; label: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(url).catch(() => {})}
      style={styles.link}
    >
      <Text
        variant="xs"
        tone="muted"
        numberOfLines={1}
        style={styles.shrink}
      >
        {label}
      </Text>
      <Icon
        icon={ExternalLinkIcon}
        size={12}
        color="mutedForeground"
      />
    </Pressable>
  )
}

/** Por qué no se puede instalar (o qué pasará), en una línea. */
function Notice({ review }: { review: HubReview }) {
  const text =
    review.verdict === "peligrosa"
      ? "No se instala: intenta cambiar las reglas del agente, sacar secretos o correr algo dañino."
      : review.existing === "propia"
        ? `Ya tienes una skill «${review.name}» que no vino de aquí (de una extensión o creada por ti). Quítala primero.`
        : review.upToDate
          ? "Ya está instalada con este mismo contenido."
          : ""
  if (!text) return null
  return (
    <Text
      variant="small"
      tone="muted"
    >
      {text}
    </Text>
  )
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  heading: { gap: 4, paddingHorizontal: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  shelf: { gap: 12, borderRadius: 28, padding: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  search: {
    flex: 1,
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12
  },
  searchInput: {
    flex: 1,
    minHeight: TOUCH,
    fontFamily: sans(400),
    fontSize: 14
  },
  candidate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  card: { gap: 8, borderRadius: 16, padding: 16 },
  cardFooter: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  review: { gap: 12 },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: TOUCH
  },
  accept: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: TOUCH,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8
  }
})
