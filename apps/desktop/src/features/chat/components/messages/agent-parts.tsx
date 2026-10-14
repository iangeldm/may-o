"use client"

import { useEffect, useState } from "react"
import {
  CheckIcon,
  CircleDashedIcon,
  CornerDownRightIcon,
  LoaderCircleIcon,
  MapIcon,
  MessageCircleQuestionIcon,
  RefreshCwIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  ZapIcon
} from "lucide-react"
import { Markdown } from "@/components/markdown"
import { cn } from "@/libs/utils"
import type { PlanChoice, RetryNotice } from "../../hooks/use-conversation"

/*
 * Lo que el motor del agente (Work y la voz) agrega a una respuesta además
 * del texto y las herramientas: la lista de tareas, el perfil, lo que se le
 * dijo mientras trabajaba, el resumen de la conversación, sus preguntas, el
 * plan del modo Plan y los reintentos.
 */

interface TodoItem {
  id: string
  text: string
  status: "pending" | "in_progress" | "done"
}

const PROFILE_LABELS: Record<string, string> = {
  codigo: "Código",
  asistente: "Asistente",
  estudio: "Estudio",
  plan: "Plan"
}

/** La lista de tareas del agente como checklist. */
export function TodoList({ items }: { items: TodoItem[] }) {
  if (items.length === 0) return null
  const done = items.filter((item) => item.status === "done").length
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-sidebar p-4">
      <p className="text-xs font-medium text-muted-foreground">
        Tareas · {done} de {items.length}
      </p>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <li
            key={item.id}
            className={cn(
              "flex items-start gap-2 text-sm",
              item.status === "done" && "text-muted-foreground line-through"
            )}
          >
            {item.status === "done" ? (
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
            ) : item.status === "in_progress" ? (
              <LoaderCircleIcon className="mt-0.5 size-4 shrink-0 animate-spin" />
            ) : (
              <CircleDashedIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            )}
            <span className="min-w-0 flex-1">{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** "Modo Estudio": el perfil con que trabaja el agente desde aquí. */
export function ProfileNote({
  profile,
  reason
}: {
  profile: string
  reason: string
}) {
  const label = PROFILE_LABELS[profile] ?? profile
  const why =
    reason === "plan"
      ? "Aprobaste el plan: ahora lo ejecuta"
      : reason === "forced"
        ? "Lo pediste"
        : "Elegido para este pedido"
  return (
    <p className="text-xs text-muted-foreground">
      <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-foreground">
        Modo {label}
      </span>{" "}
      {why}
    </p>
  )
}

/** Lo que la persona escribió o dijo mientras el agente trabajaba. */
export function SteerNote({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
      <CornerDownRightIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="text-muted-foreground">
          Le dijiste mientras trabajaba:{" "}
        </span>
        {text}
      </span>
    </p>
  )
}

/** La conversación se resumió para que quepa (se puede ver el resumen). */
export function CompactionNote({ summary }: { summary: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2 text-xs text-muted-foreground">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 self-start rounded-lg px-2 py-1 hover:bg-muted"
      >
        <ScrollTextIcon className="size-3.5" />
        Resumí la conversación anterior para que quepa
        <span className="underline">{open ? "Ocultar" : "Ver resumen"}</span>
      </button>
      {open && (
        <pre className="max-h-72 overflow-auto rounded-lg bg-sidebar p-3 font-sans whitespace-pre-wrap">
          {summary}
        </pre>
      )}
    </div>
  )
}

/** "Reintentando en 4 s…" mientras el proveedor está ocupado. */
export function RetryNote({ retry }: { retry: RetryNotice }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((retry.until - now) / 1000))
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <RefreshCwIcon className="size-3.5 animate-spin" />
      {retry.detail}{" "}
      {retry.fallback
        ? ""
        : seconds > 0
          ? `Reintento en ${seconds} s…`
          : "Reintentando…"}
    </p>
  )
}

interface ClarifyQuestion {
  question: string
  header?: string
  options: { label: string; description?: string }[]
  multiSelect?: boolean
}

interface ClarifyCardProps {
  toolCallId: string
  questions: ClarifyQuestion[]
  /** Ya respondida: se muestra lo que eligió. */
  answers?: Record<string, string>
  onAnswer?: (toolCallId: string, answers: Record<string, string>) => void
}

/** Las preguntas del agente (clarify): opciones y "Otra" con texto libre. */
export function ClarifyCard({
  toolCallId,
  questions,
  answers,
  onAnswer
}: ClarifyCardProps) {
  const [picked, setPicked] = useState<Record<string, string[]>>({})
  const [other, setOther] = useState<Record<string, string>>({})

  if (answers) {
    return (
      <div className="flex flex-col gap-1 rounded-xl bg-sidebar p-4 text-sm">
        {questions.map((item) => (
          <p key={item.question}>
            <span className="text-muted-foreground">{item.question} </span>
            {answers[item.question] ?? "—"}
          </p>
        ))}
      </div>
    )
  }

  const valueOf = (item: ClarifyQuestion) =>
    [...(picked[item.question] ?? []), other[item.question]?.trim()]
      .filter(Boolean)
      .join(", ")
  const complete = questions.every((item) => valueOf(item))

  function toggle(item: ClarifyQuestion, label: string) {
    const current = picked[item.question] ?? []
    const next = item.multiSelect
      ? current.includes(label)
        ? current.filter((value) => value !== label)
        : [...current, label]
      : [label]
    setPicked({ ...picked, [item.question]: next })
    if (!item.multiSelect) setOther({ ...other, [item.question]: "" })
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-xl bg-sidebar p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!complete || !onAnswer) return
        onAnswer(
          toolCallId,
          Object.fromEntries(
            questions.map((item) => [item.question, valueOf(item)])
          )
        )
      }}
    >
      {questions.map((item) => (
        <fieldset
          key={item.question}
          className="flex flex-col gap-2"
        >
          <legend className="mb-1 flex items-start gap-2 text-sm font-medium">
            <MessageCircleQuestionIcon className="mt-0.5 size-4 shrink-0" />
            {item.question}
          </legend>
          <div className="flex flex-wrap gap-2">
            {item.options.map((option) => {
              const active = (picked[item.question] ?? []).includes(
                option.label
              )
              return (
                <button
                  key={option.label}
                  type="button"
                  title={option.description}
                  aria-pressed={active}
                  onClick={() => toggle(item, option.label)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-foreground text-background"
                      : "bg-background hover:bg-muted"
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
          <input
            value={other[item.question] ?? ""}
            onChange={(event) => {
              setOther({ ...other, [item.question]: event.target.value })
              if (!item.multiSelect && event.target.value) {
                setPicked({ ...picked, [item.question]: [] })
              }
            }}
            placeholder="Otra respuesta…"
            maxLength={300}
            className="h-8 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </fieldset>
      ))}
      <button
        type="submit"
        disabled={!complete || !onAnswer}
        className="h-8 self-end rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50"
      >
        Responder
      </button>
    </form>
  )
}

const PLAN_CHOICES = {
  auto: "Lo ejecuta en Automático",
  manual: "Lo ejecuta en Manual, con tu aprobación",
  revise: "Pediste cambios"
} as const

interface PlanCardProps {
  toolCallId: string
  plan: string
  /** Ya elegido: se muestra qué se eligió. */
  chosen?: PlanChoice
  onChoose?: (toolCallId: string, choice: PlanChoice) => void
}

/**
 * El plan del modo Plan y cómo seguir: ejecutarlo en Automático (trabaja
 * solo), en Manual (aprobando los cambios) o pedir cambios.
 */
export function PlanCard({
  toolCallId,
  plan,
  chosen,
  onChoose
}: PlanCardProps) {
  const [feedback, setFeedback] = useState("")
  const [busy, setBusy] = useState(false)

  function choose(choice: PlanChoice["choice"]) {
    if (!onChoose) return
    setBusy(true)
    onChoose(toolCallId, {
      choice,
      ...(feedback.trim() && { feedback: feedback.trim() })
    })
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-sidebar p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <MapIcon className="size-4" />
        Plan
      </p>
      <div className="max-h-[28rem] overflow-y-auto text-sm">
        <Markdown
          text={plan}
          isWriting={false}
        />
      </div>
      {chosen ? (
        <p className="text-sm text-muted-foreground">
          {PLAN_CHOICES[chosen.choice]}
          {chosen.feedback && `: «${chosen.feedback}»`}
        </p>
      ) : (
        <>
          <input
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            placeholder="¿Algo que cambiar o agregar? (opcional)"
            maxLength={1000}
            className="h-9 rounded-lg bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy || !onChoose || !feedback.trim()}
              onClick={() => choose("revise")}
              className="mr-auto h-8 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              Pedir cambios
            </button>
            <button
              type="button"
              disabled={busy || !onChoose}
              onClick={() => choose("manual")}
              title="Te pide aprobación antes de cada cambio"
              className="flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"
            >
              <ShieldCheckIcon className="size-4" />
              Ejecutar en Manual
            </button>
            <button
              type="button"
              disabled={busy || !onChoose}
              onClick={() => choose("auto")}
              title="Trabaja solo; lo peligroso igual pregunta"
              className="flex h-8 items-center gap-1.5 rounded-lg bg-foreground px-3 text-sm font-medium text-background transition-opacity hover:opacity-85 disabled:opacity-50"
            >
              <ZapIcon className="size-4" />
              Ejecutar en Automático
            </button>
          </div>
        </>
      )}
    </div>
  )
}
