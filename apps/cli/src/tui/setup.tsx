import { Box, Text, useApp, useInput } from "ink"
import { useEffect, useState } from "react"
import { signIn } from "../account"
import { readConfig, writeConfig } from "../config"
import { listLocalModels } from "../models"
import { PROVIDERS, type Provider } from "../providers"
import { ENV_KEYS, providerKeySource, saveSecret } from "../secrets"

/*
 * `mayo setup`: de dónde sale el modelo (tu clave de un proveedor, un
 * servidor local o tu cuenta de May-O) y cuál usar. `mayo login` es solo la
 * parte de la cuenta. Las claves y la sesión van al llavero.
 */

function Field({
  label,
  initial = "",
  mask = false,
  onDone
}: {
  label: string
  initial?: string
  mask?: boolean
  onDone: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  useInput((input, key) => {
    if (key.return) return onDone(value.trim())
    if (key.backspace || key.delete)
      return setValue((text) => text.slice(0, -1))
    if (key.ctrl || key.meta || key.escape || !input) return
    setValue((text) => text + input.replace(/[\r\n]/g, ""))
  })
  return (
    <Text>
      {label}{" "}
      <Text color="cyan">{mask ? "•".repeat(value.length) : value}</Text>
      <Text inverse> </Text>
    </Text>
  )
}

function Choose<T extends string>({
  title,
  options,
  onChoose
}: {
  title: string
  options: { value: T; label: string; hint?: string }[]
  onChoose: (value: T) => void
}) {
  const [index, setIndex] = useState(0)
  useInput((_input, key) => {
    if (key.upArrow)
      setIndex((at) => (at - 1 + options.length) % options.length)
    if (key.downArrow) setIndex((at) => (at + 1) % options.length)
    if (key.return) onChoose(options[index].value)
  })
  return (
    <Box flexDirection="column">
      <Text bold>{title}</Text>
      {options.map((option, at) => (
        <Text
          key={option.value}
          color={at === index ? "cyan" : undefined}
        >
          {at === index ? "› " : "  "}
          {option.label}
          {option.hint ? <Text dimColor> {option.hint}</Text> : null}
        </Text>
      ))}
    </Box>
  )
}

type Step =
  | { kind: "source" }
  | { kind: "key"; provider: Provider }
  | { kind: "baseUrl"; provider: Provider }
  | {
      kind: "localModel"
      provider: Provider
      baseUrl: string
      models: string[]
    }
  | { kind: "model"; source: string; suggested?: string }
  | { kind: "email" }
  | { kind: "password"; email: string }
  | { kind: "working"; text: string }
  | { kind: "done"; text: string }
  | { kind: "error"; text: string; back: Step }

export function Setup({ loginOnly = false }: { loginOnly?: boolean }) {
  const { exit } = useApp()
  const [step, setStep] = useState<Step>(
    loginOnly ? { kind: "email" } : { kind: "source" }
  )
  const [saved, setSaved] = useState<Record<string, string>>({})

  useEffect(() => {
    void Promise.all(
      PROVIDERS.filter((provider) => provider.kind !== "local").map(
        async (provider) =>
          [provider.id, await providerKeySource(provider.id)] as const
      )
    ).then((found) =>
      setSaved(
        Object.fromEntries(
          found
            .filter(([, source]) => source)
            .map(([id, source]) => [
              id,
              source === "env" ? "(variable de entorno)" : "(clave guardada)"
            ])
        )
      )
    )
  }, [])

  useEffect(() => {
    if (step.kind === "done") {
      const timer = setTimeout(exit, 50)
      return () => clearTimeout(timer)
    }
  }, [step, exit])

  useInput((_input, key) => {
    if (key.escape) exit()
    if (step.kind === "error" && key.return) setStep(step.back)
  })

  const saveModel = (id: string) => {
    writeConfig({ model: id })
    setStep({
      kind: "done",
      text: `Listo: ${id}. Escribe \`mayo\` para empezar o \`mayo doctor\` para revisar.`
    })
  }

  switch (step.kind) {
    case "source":
      return (
        <Choose
          title="¿Con qué modelo trabaja mayo?"
          options={[
            ...PROVIDERS.map((provider) => ({
              value: provider.id,
              label: provider.name,
              hint:
                provider.kind === "local"
                  ? "en tu equipo"
                  : (saved[provider.id] ?? "tu clave")
            })),
            {
              value: "account",
              label: "Mi cuenta de May-O",
              hint: "correo y contraseña"
            }
          ]}
          onChoose={(value) => {
            if (value === "account") return setStep({ kind: "email" })
            const provider = PROVIDERS.find((item) => item.id === value)!
            if (provider.kind === "local")
              return setStep({ kind: "baseUrl", provider })
            if (saved[provider.id])
              return setStep({
                kind: "model",
                source: provider.id,
                suggested: provider.suggested
              })
            setStep({ kind: "key", provider })
          }}
        />
      )
    case "key":
      return (
        <Box flexDirection="column">
          <Text>
            Tu clave de {step.provider.name}
            {step.provider.keyUrl ? (
              <Text dimColor> ({step.provider.keyUrl})</Text>
            ) : null}
          </Text>
          <Text dimColor>
            Se guarda en el llavero del sistema. También sirve{" "}
            {ENV_KEYS[step.provider.id]}.
          </Text>
          <Field
            label="Clave:"
            mask
            onDone={async (key) => {
              if (!key) return
              try {
                await saveSecret(`key:${step.provider.id}`, key)
                setStep({
                  kind: "model",
                  source: step.provider.id,
                  suggested: step.provider.suggested
                })
              } catch (error) {
                setStep({
                  kind: "error",
                  text: (error as Error).message,
                  back: { kind: "source" }
                })
              }
            }}
          />
        </Box>
      )
    case "baseUrl":
      return (
        <Box flexDirection="column">
          <Text>
            ¿Dónde está {step.provider.name}? (Enter para la de siempre)
          </Text>
          <Field
            label="Dirección:"
            initial={
              readConfig().local?.[step.provider.id]?.baseUrl ??
              step.provider.baseUrl
            }
            onDone={async (value) => {
              const baseUrl = (value || step.provider.baseUrl).replace(
                /\/+$/,
                ""
              )
              setStep({
                kind: "working",
                text: `Buscando modelos en ${baseUrl}…`
              })
              const models = await listLocalModels(baseUrl)
              const local = { ...readConfig().local }
              if (baseUrl !== step.provider.baseUrl)
                local[step.provider.id] = { baseUrl }
              else delete local[step.provider.id]
              writeConfig({
                local: Object.keys(local).length ? local : undefined
              })
              if (models.length === 0) {
                setStep({
                  kind: "error",
                  text: `${step.provider.name} no responde en ${baseUrl}. Ábrelo (y carga un modelo) y vuelve a intentar. Enter para volver.`,
                  back: { kind: "baseUrl", provider: step.provider }
                })
                return
              }
              setStep({
                kind: "localModel",
                provider: step.provider,
                baseUrl,
                models
              })
            }}
          />
        </Box>
      )
    case "localModel":
      return (
        <Choose
          title={`Modelos en ${step.provider.name}`}
          options={step.models
            .slice(0, 30)
            .map((model) => ({ value: model, label: model }))}
          onChoose={(model) => saveModel(`${step.provider.id}:${model}`)}
        />
      )
    case "model":
      return (
        <Box flexDirection="column">
          <Text>
            ¿Qué modelo? (el id del proveedor; Enter para el sugerido)
          </Text>
          <Field
            label={step.source ? `${step.source}:` : "proveedor:modelo"}
            initial={step.suggested ?? ""}
            onDone={(value) =>
              value &&
              saveModel(step.source ? `${step.source}:${value}` : value)
            }
          />
        </Box>
      )
    case "email":
      return (
        <Box flexDirection="column">
          <Text>Entra con tu cuenta de May-O</Text>
          <Text dimColor>
            Si tu cuenta es solo con Google, aún no se puede entrar desde la
            terminal: usa tu clave o un modelo local.
          </Text>
          <Field
            label="Correo:"
            onDone={(email) => email && setStep({ kind: "password", email })}
          />
        </Box>
      )
    case "password":
      return (
        <Field
          label="Contraseña:"
          mask
          onDone={async (password) => {
            setStep({ kind: "working", text: "Entrando…" })
            try {
              await signIn(step.email, password)
              if (loginOnly) {
                setStep({ kind: "done", text: "Listo, entraste." })
              } else {
                // Con la cuenta, el id completo: "openrouter:…", "anthropic:…".
                setStep({
                  kind: "model",
                  source: "",
                  suggested: `openrouter:${PROVIDERS[0].suggested}`
                })
              }
            } catch (error) {
              setStep({
                kind: "error",
                text: `${(error as Error).message} Enter para volver.`,
                back: { kind: "email" }
              })
            }
          }}
        />
      )
    case "working":
      return <Text color="yellow">{step.text}</Text>
    case "done":
      return <Text color="green">{step.text}</Text>
    case "error":
      return <Text color="red">{step.text}</Text>
  }
}
