"use client"

import { useState } from "react"
import { PlusIcon, Trash2Icon } from "lucide-react"
import { Switch } from "@/components/switch"
import { useActionData } from "@/hooks/use-action-data"
import { cn } from "@/libs/utils"
import { getRoutines } from "../actions/get-routines"
import { removeRoutine } from "../actions/remove-routine"
import { saveRoutine } from "../actions/save-routine"
import type { DesktopToolName } from "../libs/desktop-tools"
import {
  ROUTINE_TEMPLATES,
  type Routine,
  type RoutineInput,
  type RoutineStep
} from "../libs/routines"

// Las acciones que se pueden poner en una rutina y el dato que piden.
const ACTIONS: {
  tool: DesktopToolName
  label: string
  field?: string
  placeholder?: string
  numeric?: boolean
}[] = [
  {
    tool: "pc_open_app",
    label: "Abrir app",
    field: "name",
    placeholder: "Spotify"
  },
  {
    tool: "pc_open_url",
    label: "Abrir página",
    field: "url",
    placeholder: "https://…"
  },
  {
    tool: "pc_open_path",
    label: "Abrir carpeta",
    field: "path",
    placeholder: "Descargas"
  },
  {
    tool: "pc_media",
    label: "Música",
    field: "action",
    placeholder: "play_pause"
  },
  {
    tool: "pc_set_volume",
    label: "Volumen %",
    field: "level",
    placeholder: "40",
    numeric: true
  },
  {
    tool: "pc_timer",
    label: "Temporizador (s)",
    field: "seconds",
    placeholder: "1500",
    numeric: true
  },
  { tool: "pc_lock", label: "Bloquear equipo" }
]

const MEDIA = [
  "play_pause",
  "next",
  "previous",
  "volume_up",
  "volume_down",
  "mute"
]

const EMPTY_DRAFT: RoutineInput = {
  name: "",
  phrases: [],
  enabled: true,
  steps: [{ kind: "say", text: "" }]
}

/** La lista de rutinas de voz, con plantillas y un editor de pasos. */
export function RoutinesEditor() {
  const routines = useActionData(getRoutines)
  const [editing, setEditing] = useState<{
    id: string | null
    draft: RoutineInput
  } | null>(null)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(id: string | null, draft: RoutineInput) {
    setSaving(true)
    const result = await saveRoutine(id, draft)
    setSaving(false)
    if (result.error) return setError(result.error)
    setError("")
    setEditing(null)
    routines.setData(await getRoutines())
  }

  async function remove(id: string) {
    await removeRoutine(id)
    routines.setData((routines.data ?? []).filter((item) => item.id !== id))
  }

  const list = routines.data ?? []
  const missing = ROUTINE_TEMPLATES.filter(
    (template) => !list.some((item) => item.name === template.name)
  )

  return (
    <div className="flex flex-col gap-3">
      {list.map((routine) => (
        <RoutineRow
          key={routine.id}
          routine={routine}
          onToggle={(enabled) => void save(routine.id, { ...routine, enabled })}
          onEdit={() => setEditing({ id: routine.id, draft: routine })}
          onRemove={() => void remove(routine.id)}
        />
      ))}
      {routines.data && list.length === 0 && (
        <p className="text-sm text-muted-foreground">Aún no tienes rutinas.</p>
      )}

      {editing ? (
        <RoutineForm
          draft={editing.draft}
          saving={saving}
          error={error}
          onChange={(draft) => setEditing({ ...editing, draft })}
          onCancel={() => {
            setEditing(null)
            setError("")
          }}
          onSave={() => void save(editing.id, editing.draft)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditing({ id: null, draft: EMPTY_DRAFT })}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85"
          >
            <PlusIcon className="size-3.5" />
            Nueva rutina
          </button>
          {missing.map((template) => (
            <button
              key={template.name}
              type="button"
              onClick={() => void save(null, template)}
              className="h-8 rounded-lg bg-muted/60 px-3 text-sm transition-colors hover:bg-muted"
            >
              + {template.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function RoutineRow({
  routine,
  onToggle,
  onEdit,
  onRemove
}: {
  routine: Routine
  onToggle: (enabled: boolean) => void
  onEdit: () => void
  onRemove: () => void
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted/40 px-3 py-2.5">
      <button
        type="button"
        onClick={onEdit}
        className="min-w-0 flex-1 text-left"
      >
        <p className="truncate text-sm font-medium">{routine.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          «{routine.phrases.join("», «")}» · {routine.steps.length}{" "}
          {routine.steps.length === 1 ? "paso" : "pasos"}
        </p>
      </button>
      <Switch
        checked={routine.enabled}
        onChange={(event) => onToggle(event.target.checked)}
        aria-label={`Activar ${routine.name}`}
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Borrar ${routine.name}`}
        className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
      >
        <Trash2Icon className="size-4" />
      </button>
    </div>
  )
}

interface RoutineFormProps {
  draft: RoutineInput
  saving: boolean
  error: string
  onChange: (draft: RoutineInput) => void
  onCancel: () => void
  onSave: () => void
}

function RoutineForm({
  draft,
  saving,
  error,
  onChange,
  onCancel,
  onSave
}: RoutineFormProps) {
  const setStep = (index: number, step: RoutineStep) =>
    onChange({
      ...draft,
      steps: draft.steps.map((item, at) => (at === index ? step : item))
    })

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3">
      <input
        value={draft.name}
        onChange={(event) => onChange({ ...draft, name: event.target.value })}
        placeholder="Nombre (p. ej. Modo trabajo)"
        maxLength={60}
        className="h-9 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <input
        defaultValue={draft.phrases.join(", ")}
        onChange={(event) =>
          onChange({
            ...draft,
            phrases: event.target.value
              .split(",")
              .map((phrase) => phrase.trim())
              .filter(Boolean)
          })
        }
        placeholder="Frases que la disparan, separadas por coma"
        className="h-9 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />

      <ol className="flex flex-col gap-2">
        {draft.steps.map((step, index) => (
          <li
            key={index}
            className="flex items-center gap-2"
          >
            <span className="w-4 text-xs text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <StepFields
              step={step}
              onChange={(next) => setStep(index, next)}
            />
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...draft,
                  steps: draft.steps.filter((_, at) => at !== index)
                })
              }
              aria-label="Quitar paso"
              className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
            >
              <Trash2Icon className="size-3.5" />
            </button>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={draft.steps.length >= 12}
          onClick={() =>
            onChange({
              ...draft,
              steps: [...draft.steps, { kind: "say", text: "" }]
            })
          }
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          <PlusIcon className="size-3.5" />
          Paso
        </button>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <span className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 rounded-lg px-3 text-sm transition-colors hover:bg-muted"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="h-8 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </span>
      </div>
    </div>
  )
}

const FIELD =
  "h-8 min-w-0 rounded-lg bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"

/** Un paso: decir algo, hacer una acción o preguntarle al modelo. */
function StepFields({
  step,
  onChange
}: {
  step: RoutineStep
  onChange: (step: RoutineStep) => void
}) {
  const kind = step.kind === "action" ? step.tool : step.kind
  const action =
    step.kind === "action"
      ? ACTIONS.find((item) => item.tool === step.tool)
      : undefined
  const value =
    step.kind === "say"
      ? step.text
      : step.kind === "ask"
        ? step.prompt
        : action?.field
          ? String(step.input[action.field] ?? "")
          : ""

  function changeKind(next: string) {
    if (next === "say") return onChange({ kind: "say", text: "" })
    if (next === "ask") return onChange({ kind: "ask", prompt: "" })
    onChange({ kind: "action", tool: next as DesktopToolName, input: {} })
  }

  function changeValue(text: string) {
    if (step.kind === "say") return onChange({ ...step, text })
    if (step.kind === "ask") return onChange({ ...step, prompt: text })
    if (!action?.field) return
    onChange({
      ...step,
      input: { [action.field]: action.numeric ? Number(text) || 0 : text }
    })
  }

  return (
    <div className="flex min-w-0 flex-1 gap-2">
      <select
        value={kind}
        onChange={(event) => changeKind(event.target.value)}
        className={cn(FIELD, "w-40 shrink-0")}
      >
        <option value="say">Decir</option>
        <option value="ask">Preguntarle</option>
        {ACTIONS.map((item) => (
          <option
            key={item.tool}
            value={item.tool}
          >
            {item.label}
          </option>
        ))}
      </select>
      {step.kind === "action" && action?.field === "action" ? (
        <select
          value={value || "play_pause"}
          onChange={(event) => changeValue(event.target.value)}
          className={cn(FIELD, "flex-1")}
        >
          {MEDIA.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      ) : step.kind !== "action" || action?.field ? (
        <input
          value={value}
          inputMode={action?.numeric ? "numeric" : undefined}
          onChange={(event) => changeValue(event.target.value)}
          placeholder={
            step.kind === "say"
              ? "Lo que dice"
              : step.kind === "ask"
                ? "Lo que le pregunta al modelo"
                : action?.placeholder
          }
          className={cn(FIELD, "flex-1")}
        />
      ) : (
        <span className="flex-1" />
      )}
    </div>
  )
}
