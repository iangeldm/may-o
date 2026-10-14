import { Box, Text, useInput } from "ink"
import { useState } from "react"
import { describeTool, previewOf } from "../tool-text"
import type { PendingApproval, PendingQuestion } from "../turn"
import { DiffView } from "./message-view"

/*
 * Lo que el agente espera de ti: permiso para una herramienta, respuestas a
 * sus preguntas (clarify) o cómo seguir con el plan (plan_exit). Con flechas
 * y Enter, o la tecla de cada opción.
 */

interface Option {
  key: string
  label: string
}

function Select({
  options,
  onChoose
}: {
  options: Option[]
  onChoose: (key: string) => void
}) {
  const [index, setIndex] = useState(0)
  useInput((input, key) => {
    if (key.upArrow) setIndex((at) => Math.max(0, at - 1))
    if (key.downArrow) setIndex((at) => Math.min(options.length - 1, at + 1))
    if (key.return) onChoose(options[index].key)
    const direct = options.find((option) => option.key === input.toLowerCase())
    if (direct) onChoose(direct.key)
  })
  return (
    <Box flexDirection="column">
      {options.map((option, at) => (
        <Text
          key={option.key}
          color={at === index ? "cyan" : undefined}
        >
          {at === index ? "› " : "  "}[{option.key}] {option.label}
        </Text>
      ))}
    </Box>
  )
}

function FreeText({
  label,
  onDone
}: {
  label: string
  onDone: (text: string) => void
}) {
  const [text, setText] = useState("")
  useInput((input, key) => {
    if (key.return) return onDone(text.trim())
    if (key.backspace || key.delete)
      return setText((value) => value.slice(0, -1))
    if (key.ctrl || key.meta || key.escape || !input) return
    setText((value) => value + input)
  })
  return (
    <Text>
      {label} <Text color="cyan">{text}</Text>
      <Text inverse> </Text>
    </Text>
  )
}

export function ApprovalPrompt({
  approval,
  onAnswer
}: {
  approval: PendingApproval
  onAnswer: (answer: "yes" | "always" | "no") => void
}) {
  const command = approval.tool === "sh_run" || approval.tool === "sh_start"
  const preview = previewOf(approval.tool, approval.input)
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="yellow"
      paddingX={1}
      marginTop={1}
    >
      <Text color="yellow">¿Permitir?</Text>
      <Text bold>{describeTool(approval.tool, approval.input)}</Text>
      <DiffView lines={preview} />
      <Select
        options={[
          { key: "s", label: "Sí" },
          ...(command
            ? [{ key: "a", label: "Sí, siempre este tipo de comando" }]
            : []),
          { key: "n", label: "No" }
        ]}
        onChoose={(key) =>
          onAnswer(key === "s" ? "yes" : key === "a" ? "always" : "no")
        }
      />
    </Box>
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
  const questions = (
    (question.input as { questions?: ClarifyQuestion[] })?.questions ?? []
  ).slice(0, 4)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [typing, setTyping] = useState(false)
  const current = questions[step]

  const answer = (text: string) => {
    const next = { ...answers, [current.question]: text }
    setTyping(false)
    if (step + 1 >= questions.length) onAnswer({ answers: next })
    else {
      setAnswers(next)
      setStep(step + 1)
    }
  }

  if (!current) return null
  const options = current.options.map((option, index) => ({
    key: String(index + 1),
    label: option.description
      ? `${option.label} — ${option.description}`
      : option.label
  }))
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="cyan"
      paddingX={1}
      marginTop={1}
    >
      <Text color="cyan">
        {current.header ? `${current.header} · ` : ""}
        {questions.length > 1 ? `(${step + 1}/${questions.length}) ` : ""}
        {current.question}
      </Text>
      {typing ? (
        <FreeText
          label="Tu respuesta:"
          onDone={(text) => (text ? answer(text) : setTyping(false))}
        />
      ) : (
        <Select
          key={step}
          options={[...options, { key: "o", label: "Otra respuesta…" }]}
          onChoose={(key) =>
            key === "o"
              ? setTyping(true)
              : answer(current.options[Number(key) - 1]?.label ?? key)
          }
        />
      )}
    </Box>
  )
}

export type PlanChoice = {
  choice: "auto" | "manual" | "changes"
  feedback?: string
}

export function PlanPrompt({
  question,
  onAnswer
}: {
  question: PendingQuestion
  onAnswer: (choice: PlanChoice) => void
}) {
  const plan = String((question.input as { plan?: string })?.plan ?? "")
  const [asking, setAsking] = useState(false)
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor="magenta"
      paddingX={1}
      marginTop={1}
    >
      <Text color="magenta">El plan</Text>
      <Text>{plan.trim()}</Text>
      {asking ? (
        <FreeText
          label="¿Qué cambio?"
          onDone={(feedback) => onAnswer({ choice: "changes", feedback })}
        />
      ) : (
        <Select
          options={[
            { key: "a", label: "Ejecutar en Automático" },
            { key: "m", label: "Ejecutar en Manual (apruebo cada cambio)" },
            { key: "c", label: "Pedir cambios" }
          ]}
          onChoose={(key) =>
            key === "c"
              ? setAsking(true)
              : onAnswer({ choice: key === "a" ? "auto" : "manual" })
          }
        />
      )}
    </Box>
  )
}
