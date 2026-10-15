"use client"

import { type FormEvent, useState } from "react"
import { ExternalLinkIcon, GitBranchIcon, SearchIcon } from "lucide-react"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DialogButton } from "@/components/dialog-button"
import { StatusPill, type StatusTone } from "@/components/status-pill"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from "@/components/ui/dialog"
import type { HubCandidateRow, HubReview, HubSkillRow } from "@/features/work"
import { browseHubSkills } from "@/features/work/actions/browse-hub-skills"
import { getHubSkills } from "@/features/work/actions/get-hub-skills"
import { installHubSkill } from "@/features/work/actions/install-hub-skill"
import { removeHubSkill } from "@/features/work/actions/remove-hub-skill"
import { reviewHubSkill } from "@/features/work/actions/review-hub-skill"
import { useActionData } from "@/hooks/use-action-data"
import { CardGrid } from "../discover/card-section"

const VERDICT: Record<HubReview["verdict"], StatusTone> = {
  segura: "success",
  precaución: "warning",
  peligrosa: "danger"
}

const STATE: Record<HubSkillRow["state"], { tone: StatusTone; label: string }> =
  {
    ok: { tone: "success", label: "Intacta" },
    modificada: { tone: "warning", label: "Modificada" },
    falta: { tone: "danger", label: "Falta la carpeta" }
  }

/**
 * Skills Hub (solo en el escritorio): skills del formato de agentskills.io
 * desde GitHub o una URL. Se revisan antes de instalar (formato, inyecciones,
 * scripts) y quedan como skills personales de Work, con su commit anotado.
 */
export function HubSkills() {
  const [version, setVersion] = useState(0)
  const installed = useActionData(getHubSkills, String(version))
  const [source, setSource] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [found, setFound] = useState<HubCandidateRow[] | null>(null)
  const [review, setReview] = useState<HubReview | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  // Fuera del escritorio (o sin sesión) no hay skills locales.
  if (installed.data === null) return null

  const refresh = () => setVersion((value) => value + 1)

  async function search(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setFound(null)
    const result = await browseHubSkills(source)
    setBusy(false)
    if (result.error) return setError(result.error)
    const list = result.found ?? []
    // Una sola skill: directo a revisarla.
    if (list.length === 1) return void open(list[0].source)
    setFound(list)
  }

  async function open(target: string, update = false) {
    setBusy(true)
    setError("")
    const result = await reviewHubSkill(target, update)
    setBusy(false)
    if (result.error) return setError(result.error)
    setReview(result.review ?? null)
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1 px-1">
        <h2 className="flex items-center gap-2 font-medium">
          <GitBranchIcon className="size-4" />
          Desde GitHub
        </h2>
        <p className="text-sm text-muted-foreground">
          Skills del formato de agentskills.io (una carpeta con SKILL.md). Se
          revisan antes de instalar y quedan en este equipo para Work y el
          asistente de voz.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-[28px] bg-sidebar p-3">
        <form
          onSubmit={search}
          className="flex gap-2"
        >
          <input
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="dueño/repo, dueño/repo/ruta o URL de GitHub"
            aria-label="Fuente de la skill"
            className="h-10 min-w-0 flex-1 rounded-xl bg-background px-3 text-sm outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring/40"
          />
          <DialogButton
            type="submit"
            tone="primary"
            disabled={busy || !source.trim()}
            className="flex h-10 items-center gap-1.5"
          >
            <SearchIcon className="size-4" />
            {busy ? "Buscando…" : "Buscar"}
          </DialogButton>
        </form>
        {error && (
          <p
            role="alert"
            className="px-1 text-sm text-destructive"
          >
            {error}
          </p>
        )}

        {found && found.length === 0 && (
          <p className="px-1 text-sm text-muted-foreground">
            No hay skills (carpetas con SKILL.md) en esa fuente.
          </p>
        )}
        {found && found.length > 0 && (
          <ul className="flex flex-col gap-1">
            {found.map((candidate) => (
              <li
                key={candidate.source}
                className="flex items-center justify-between gap-3 rounded-xl bg-background px-3 py-2 text-sm"
              >
                <span className="min-w-0">
                  <span className="font-medium">{candidate.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {candidate.source}
                  </span>
                </span>
                <DialogButton
                  disabled={busy}
                  onClick={() => open(candidate.source)}
                >
                  Revisar
                </DialogButton>
              </li>
            ))}
          </ul>
        )}
      </div>

      {installed.data && installed.data.length > 0 && (
        <CardGrid>
          {installed.data.map((skill) => (
            <InstalledCard
              key={skill.name}
              skill={skill}
              busy={busy}
              onUpdate={() => open(skill.name, true)}
              onRemove={() => setRemoving(skill.name)}
            />
          ))}
        </CardGrid>
      )}

      <ReviewDialog
        review={review}
        onClose={() => setReview(null)}
        onInstalled={() => {
          setReview(null)
          setFound(null)
          refresh()
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={`¿Quitar «${removing}»?`}
        confirmLabel="Quitar"
        onConfirm={async () => {
          const result = await removeHubSkill(removing ?? "")
          if (result.error) return result.error
          setRemoving(null)
          refresh()
        }}
      >
        Deja de estar disponible para Work. La carpeta queda archivada en
        skills/.archive, no se borra.
      </ConfirmDialog>
    </section>
  )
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
  const state = STATE[skill.state]

  return (
    <article className="flex flex-col gap-2 rounded-2xl bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate font-medium">{skill.name}</p>
        <StatusPill tone={state.tone}>{state.label}</StatusPill>
      </div>
      <a
        href={skill.url}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
      >
        {skill.ref}
        {skill.commit && ` @${skill.commit.slice(0, 7)}`}
        <ExternalLinkIcon className="size-3 shrink-0" />
      </a>
      {skill.state === "modificada" && (
        <p className="text-xs text-warning">
          Cambió después de instalarla: {skill.modified.join(", ")}
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <StatusPill tone={VERDICT[skill.verdict]}>
          Revisión: {skill.verdict}
        </StatusPill>
        <div className="flex gap-1">
          <DialogButton
            disabled={busy}
            onClick={onUpdate}
          >
            Actualizar
          </DialogButton>
          <DialogButton onClick={onRemove}>Quitar</DialogButton>
        </div>
      </div>
    </article>
  )
}

function ReviewDialog({
  review,
  onClose,
  onInstalled
}: {
  review: HubReview | null
  onClose: () => void
  onInstalled: () => void
}) {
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
    const result = await installHubSkill(review.token, accept)
    setBusy(false)
    if (result.error) return setError(result.error)
    setAccept(false)
    onInstalled()
  }

  const blocked =
    !review ||
    review.verdict === "peligrosa" ||
    review.existing === "personal" ||
    review.upToDate ||
    (review.verdict === "precaución" && !accept)

  return (
    <Dialog
      open={review !== null}
      onOpenChange={(open) => !open && close()}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {review && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <DialogTitle>{review.name}</DialogTitle>
                <StatusPill tone={VERDICT[review.verdict]}>
                  {review.verdict}
                </StatusPill>
              </div>
              <DialogDescription>
                {review.description || "Sin descripción."}
              </DialogDescription>
              <a
                href={review.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                {review.ref}
                {review.commit && ` @${review.commit.slice(0, 7)}`}
                {review.license && ` · ${review.license}`}
                <ExternalLinkIcon className="size-3" />
              </a>
            </div>

            {review.findings.length > 0 && (
              <ul className="flex flex-col gap-1.5 text-sm">
                {review.findings.map((finding, index) => (
                  <li
                    key={index}
                    className={
                      finding.level === "peligrosa"
                        ? "text-destructive"
                        : finding.level === "precaución"
                          ? "text-warning"
                          : "text-muted-foreground"
                    }
                  >
                    <span className="font-mono text-xs">{finding.file}</span> ·{" "}
                    {finding.message}
                  </li>
                ))}
              </ul>
            )}

            <div className="text-sm">
              <p className="font-medium">
                {review.files.length === 1
                  ? "1 archivo"
                  : `${review.files.length} archivos`}
              </p>
              <p className="font-mono text-xs break-all text-muted-foreground">
                {review.files.join(" · ")}
              </p>
              {review.skipped.length > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  No se bajan:{" "}
                  {review.skipped
                    .map((item) => `${item.path} (${item.reason})`)
                    .join(", ")}
                </p>
              )}
            </div>

            {review.changes && !review.upToDate && (
              <p className="text-sm text-muted-foreground">
                Cambios desde la versión instalada:{" "}
                {[
                  ...review.changes.added.map((file) => `+${file}`),
                  ...review.changes.changed.map((file) => `~${file}`),
                  ...review.changes.removed.map((file) => `−${file}`)
                ].join(", ") || "ninguno en los archivos"}
              </p>
            )}

            <Notice review={review} />

            {review.verdict === "precaución" && !review.upToDate && (
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={accept}
                  onChange={(event) => setAccept(event.target.checked)}
                  className="mt-0.5 accent-foreground"
                />
                Leí lo que marca la revisión y la quiero instalar igual.
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="text-sm text-destructive"
              >
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <DialogButton onClick={close}>Cancelar</DialogButton>
              <DialogButton
                tone="primary"
                disabled={blocked || busy}
                onClick={install}
              >
                {busy
                  ? "Instalando…"
                  : review.existing === "hub"
                    ? "Actualizar"
                    : "Instalar"}
              </DialogButton>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Por qué no se puede instalar (o qué pasará), en una línea. */
function Notice({ review }: { review: HubReview }) {
  const text =
    review.verdict === "peligrosa"
      ? "No se instala: intenta cambiar las reglas del agente, sacar secretos o correr algo dañino."
      : review.existing === "personal"
        ? `Ya tienes una skill personal «${review.name}» que no vino de aquí. Archívala o renómbrala primero.`
        : review.upToDate
          ? "Ya está instalada en este mismo commit."
          : review.existing === "official"
            ? "Tiene el mismo nombre que una skill oficial de May-O: la tuya la reemplaza en Work."
            : ""
  if (!text) return null
  return <p className="text-sm text-muted-foreground">{text}</p>
}
