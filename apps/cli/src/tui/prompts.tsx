import { Box, Text, useInput } from "ink"
import { type ReactNode, useState } from "react"
import { describeTool, previewOf } from "../tool-text"
import type { PendingApproval, PendingQuestion } from "../turn"
import { Markdown } from "./markdown"
import { DiffView } from "./message-view"
import { useTheme } from "./theme"
import { Keys } from "./ui/dialog"
import { TextField, useField } from "./ui/field"

/*
 * Lo que el agente espera de ti, en el lugar del composer: permiso para una
 * herramienta, respuestas a sus preguntas (clarify, también de varias
 * opciones) o cómo seguir con el plan (plan_exit). Con ↑/↓ y Enter, o la
 * tecla de cada opción.
 */

interface Option {
  key: string
  label: string
  hint?: string
}

function Choices({
  options,
  onChoose,
  multi = false,
  active = true
}: {
  options: Option[]
  onChoose: (keys: string[]) => void
  multi?: boolean
  active?: boolean
}) {
  const theme = useTheme()
  const [index, setIndex] = useState(0)
  const [checked, setChecked] = useState<string[]>([])
  useInput(
    (input, key) => {
      if (key.upArrow) return setIndex((at) => Math.max(0, at - 1))
      if (key.downArrow)
        return setIndex((at) => Math.min(options.length - 1, at + 1))
      const current = options[index]
      if (multi && input === " " && current) {
        return setChecked((all) =>
          all.includes(current.key)
            ? all.filter((item) => item !== current.key)
            : [...all, current.key]
        )
      }
      if (key.return && current) {
        return onChoose(
          multi && checked.length > 0 && current.key !== "o"
            ? checked
            : [current.key]
        )
      }
      const direct = options.find(
        (option) => option.key === input.toLowerCase()
      )
      if (direct && !multi) onChoose([direct.key])
    },
    { isActive: active }
  )
  return (
    <Box flexDirection="column">
      {options.map((option, at) => (
        <Box
          key={option.key}
          backgroundColor={at === index ? theme.selected : undefined}
          paddingX={1}
        >
          <Text wrap="truncate-end">
            <Text color={theme.muted}>
              {multi && option.key !== "o"
                ? checked.includes(option.key)
                  ? "☑ "
                  : "☐ "
                : `${option.key}  `}
            </Text>
            <Text
              color={theme.fg}
              bold={at === index}
            >
              {option.label}
            </Text>
            {option.hint ? (
              <Text color={theme.muted}> {option.hint}</Text>
            ) : null}
          </Text>
        </Box>
      ))}
    </Box>
  )
}

function Panel({
  title,
  color,
  children,
  keys
}: {
  title: string
  color: string
  children: ReactNode
  keys: [string, string][]
}) {
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={color}
      paddingX={1}
    >
      <Text
        color={color}
        bold
      >
        {title}
      </Text>
      <Box
        flexDirection="column"
        marginTop={1}
      >
        {children}
      </Box>
      <Box marginTop={1}>
        <Keys keys={keys} />
      </Box>
    </Box>
  )
}

export function ApprovalPrompt({
  approval,
  onAnswer
}: {
  approval: PendingApproval
  onAnswer: (answer: "yes" | "always" | "no") => void
}) {
  const theme = useTheme()
  const command = approval.tool === "sh_run" || approval.tool === "sh_start"
  const preview = previewOf(approval.tool, approval.input)
  return (
    <Panel
      title="¿Lo dejo hacer esto?"
      color={theme.warning}
      keys={[
        ["s", "sí"],
        ...(command ? ([["a", "sí, siempre"]] as [string, string][]) : []),
        ["n", "no"]
      ]}
    >
      <Text
        color={theme.fg}
        bold
      >
        {describeTool(approval.tool, approval.input)}
      </Text>
      <DiffView lines={preview} />
      <Box marginTop={1}>
        <Choices
          options={[
            { key: "s", label: "Sí" },
            ...(command
              ? [
                  {
                    key: "a",
                    label:
                      "Sí, y no volver a preguntar por este tipo de comando"
                  }
                ]
              : []),
            { key: "n", label: "No" }
          ]}
          onChoose={([key]) =>
            onAnswer(key === "s" ? "yes" : key === "a" ? "always" : "no")
          }
        />
      </Box>
    </Panel>
  )
}

interface ClarifyQuestion {
  question: string
  header?: string
  options: { label: string; description?: string }[]
  multiSelect?: boolean
}

/** Las preguntas de clarify, de a una. Devuelve { answers: { pregunta: respuesta } }. */
export function ClarifyPrompt({
  question,
  onAnswer
}: {
  question: PendingQuestion
  onAnswer: (output: { answers: Record<string, string> }) => void
}) {
  const theme = useTheme()
  const questions = (
    (question.input as { questions?: ClarifyQuestion[] })?.questions ?? []
  ).slice(0, 4)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [typing, setTyping] = useState(false)
  const field = useField()
  const current = questions[step]

  const answer = (text: string) => {
    const next = { ...answers, [current!.question]: text }
    setTyping(false)
    field.setBuffer({ text: "", cursor: 0 })
    if (step + 1 >= questions.length) onAnswer({ answers: next })
    else {
      setAnswers(next)
      setStep(step + 1)
    }
  }

  if (!current) return null
  const multi = Boolean(current.multiSelect)
  return (
    <Panel
      title={`${current.header ? `${current.header} · ` : ""}${questions.length > 1 ? `${step + 1} de ${questions.length}` : "Una pregunta"}`}
      color={theme.info}
      keys={
        typing
          ? [["enter", "responder"]]
          : multi
            ? [
                ["espacio", "marcar"],
                ["enter", "listo"]
              ]
            : [
                ["1-9", "elegir"],
                ["o", "otra respuesta"]
              ]
      }
    >
      <Text color={theme.fg}>{current.question}</Text>
      <Box marginTop={1}>
        {typing ? (
          <Box>
            <Text color={theme.faint}>{"› "}</Text>
            <TextField
              value={field.buffer}
              onChange={field.setBuffer}
              placeholder="Tu respuesta"
              onSubmit={(text) => (text ? answer(text) : setTyping(false))}
            />
          </Box>
        ) : (
          <Choices
            key={step}
            multi={multi}
            options={[
              ...current.options.map((option, index) => ({
                key: String(index + 1),
                label: option.label,
                hint: option.description
              })),
              { key: "o", label: "Otra respuesta…" }
            ]}
            onChoose={(keys) =>
              keys[0] === "o"
                ? setTyping(true)
                : answer(
                    keys
                      .map(
                        (key) => current.options[Number(key) - 1]?.label ?? key
                      )
                      .join(", ")
                  )
            }
          />
        )}
      </Box>
    </Panel>
  )
}

export type PlanChoice = {
  choice: "auto" | "manual" | "changes"
  feedback?: string
}

export function PlanPrompt({
  question,
  onAnswer,
  maxLines = 20
}: {
  question: PendingQuestion
  onAnswer: (choice: PlanChoice) => void
  maxLines?: number
}) {
  const theme = useTheme()
  const plan = String((question.input as { plan?: string })?.plan ?? "").trim()
  const [asking, setAsking] = useState(false)
  const field = useField()
  const lines = plan.split("\n")
  const shown =
    lines.length > maxLines
      ? `${lines.slice(0, maxLines).join("\n")}\n\n… ${lines.length - maxLines} líneas más (el plan completo queda en la conversación)`
      : plan
  return (
    <Panel
      title="El plan"
      color={theme.info}
      keys={
        asking
          ? [["enter", "mandar"]]
          : [
              ["a", "automático"],
              ["m", "manual"],
              ["c", "cambios"]
            ]
      }
    >
      <Markdown text={shown} />
      <Box marginTop={1}>
        {asking ? (
          <Box>
            <Text color={theme.faint}>{"› "}</Text>
            <TextField
              value={field.buffer}
              onChange={field.setBuffer}
              placeholder="¿Qué cambio?"
              onSubmit={(feedback) => onAnswer({ choice: "changes", feedback })}
            />
          </Box>
        ) : (
          <Choices
            options={[
              { key: "a", label: "Hacerlo en Automático" },
              { key: "m", label: "Hacerlo en Manual (apruebo cada cambio)" },
              { key: "c", label: "Pedir cambios" }
            ]}
            onChoose={([key]) =>
              key === "c"
                ? setAsking(true)
                : onAnswer({ choice: key === "a" ? "auto" : "manual" })
            }
          />
        )}
      </Box>
    </Panel>
  )
}
