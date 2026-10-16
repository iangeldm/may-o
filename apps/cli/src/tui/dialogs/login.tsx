import { Box, Text, useInput } from "ink"
import { useEffect, useState } from "react"
import { type DeviceLogin, signIn, startBrowserLogin } from "../../account"
import { useTheme } from "../theme"
import { Dialog } from "../ui/dialog"
import { TextField, useField } from "../ui/field"
import { Spinner } from "../ui/toast"

/*
 * Entrar con tu cuenta de May-O. Lo principal es el navegador: se abre la
 * web con un código, lo comparas y autorizas (sirve con Google y por SSH).
 * «p» cambia a correo y contraseña.
 */

type Step =
  | { kind: "browser" }
  | { kind: "email" }
  | { kind: "password"; email: string }
  | { kind: "working" }

export function LoginDialog({
  onDone,
  onClose
}: {
  onDone: (email: string) => void
  onClose: () => void
}) {
  const theme = useTheme()
  const [step, setStep] = useState<Step>({ kind: "browser" })
  const [device, setDevice] = useState<DeviceLogin | null>(null)
  const [error, setError] = useState<string | null>(null)
  const email = useField()
  const password = useField()

  useEffect(() => {
    if (step.kind !== "browser") return
    let alive = true
    let started: DeviceLogin | null = null
    setError(null)
    startBrowserLogin()
      .then((login) => {
        started = login
        if (!alive) return login.cancel()
        setDevice(login)
        return login.done.then((session) => {
          if (alive) onDone(session.user?.email ?? "")
        })
      })
      .catch((reason: Error) => alive && setError(reason.message))
    return () => {
      alive = false
      started?.cancel()
    }
  }, [step.kind === "browser"])

  useInput((input, key) => {
    if (key.escape) return onClose()
    if (step.kind === "browser" && input === "p") {
      device?.cancel()
      setStep({ kind: "email" })
    }
  })

  const withPassword = async (value: string, address: string) => {
    setStep({ kind: "working" })
    try {
      await signIn(address, value)
      onDone(address)
    } catch (reason) {
      setError((reason as Error).message)
      password.setBuffer({ text: "", cursor: 0 })
      setStep({ kind: "password", email: address })
    }
  }

  return (
    <Dialog
      title="Entrar con tu cuenta de May-O"
      keys={
        step.kind === "browser"
          ? [
              ["p", "con correo y contraseña"],
              ["esc", "cancelar"]
            ]
          : [["enter", "seguir"]]
      }
    >
      {step.kind === "browser" && (
        <Box flexDirection="column">
          {!device && !error && (
            <Text color={theme.muted}>
              <Spinner color={theme.muted} /> Pidiendo un código…
            </Text>
          )}
          {device && (
            <>
              <Text color={theme.muted}>
                Abrimos tu navegador. Revisa que el código sea el mismo y
                autoriza:
              </Text>
              <Box marginY={1}>
                <Text
                  bold
                  color={theme.fg}
                >
                  {device.userCode.split("").join(" ")}
                </Text>
              </Box>
              <Text color={theme.muted}>
                ¿No se abrió? Entra a{" "}
                <Text
                  color={theme.fg}
                  underline
                >
                  {device.url}
                </Text>
              </Text>
              <Box marginTop={1}>
                <Text color={theme.faint}>
                  <Spinner color={theme.faint} /> Esperando que autorices…
                </Text>
              </Box>
            </>
          )}
        </Box>
      )}
      {step.kind === "email" && (
        <Box flexDirection="column">
          <Text color={theme.muted}>Tu correo</Text>
          <TextField
            value={email.buffer}
            onChange={email.setBuffer}
            placeholder="tu@correo.com"
            onSubmit={(value) =>
              value && setStep({ kind: "password", email: value })
            }
          />
        </Box>
      )}
      {step.kind === "password" && (
        <Box flexDirection="column">
          <Text color={theme.muted}>Contraseña de {step.email}</Text>
          <TextField
            value={password.buffer}
            onChange={password.setBuffer}
            mask
            onSubmit={(value) => value && withPassword(value, step.email)}
          />
        </Box>
      )}
      {step.kind === "working" && (
        <Text color={theme.muted}>
          <Spinner color={theme.muted} /> Entrando…
        </Text>
      )}
      {error && (
        <Box marginTop={1}>
          <Text color={theme.alarm}>{error}</Text>
        </Box>
      )}
    </Dialog>
  )
}
