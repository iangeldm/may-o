import { render } from "ink"
import { parseArgs } from "node:util"
import { closeStores } from "@may-o/agent"
import { signOut } from "./account"
import { type PermissionMode, readConfig } from "./config"
import { formatChecks, runDoctor } from "./doctor"
import { readStdin, runHeadless } from "./headless"
import { resolveModel } from "./models"
import { openSession } from "./session"
import { App } from "./tui/app"
import { Setup } from "./tui/setup"

/*
 * `mayo`: el agente de May-O en la terminal.
 *
 *   mayo [pregunta]        la TUI (con una primera pregunta, opcional)
 *   mayo -p "…"            sin interfaz: la respuesta por stdout
 *   mayo -c                sigue la última conversación de esta carpeta
 *   mayo setup | login | logout | doctor
 */

const HELP = `mayo ${__MAYO_VERSION__} — el agente de May-O en la terminal

Uso:
  mayo [pregunta]            abre la TUI (con una primera pregunta, opcional)
  mayo -p "pregunta"         responde sin interfaz (también lee de una tubería)
  mayo setup                 elige el modelo (clave propia, local o tu cuenta)
  mayo login | logout        entra o sal de tu cuenta de May-O
  mayo doctor                revisa la instalación

Opciones:
  -p, --print               sin interfaz: la respuesta por stdout
  -c, --continue            sigue la última conversación de esta carpeta
  -r, --resume <id>         sigue esa conversación
  -m, --model <id>          proveedor:modelo para esta vez
      --mode <modo>         manual (pregunta), auto (solo lo peligroso) o plan
      --auto                igual que --mode auto
  -C, --cwd <carpeta>       trabaja en otra carpeta
      --json                con -p: una línea JSON al final
  -q, --quiet               con -p: sin lo que va haciendo (stderr)
  -v, --version
  -h, --help`

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      print: { type: "boolean", short: "p" },
      continue: { type: "boolean", short: "c" },
      resume: { type: "string", short: "r" },
      model: { type: "string", short: "m" },
      mode: { type: "string" },
      auto: { type: "boolean" },
      cwd: { type: "string", short: "C" },
      json: { type: "boolean" },
      quiet: { type: "boolean", short: "q" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" }
    }
  })

  if (values.help) return print(HELP)
  if (values.version) return print(__MAYO_VERSION__)

  const [command] = positionals
  switch (command) {
    case "doctor": {
      const checks = await runDoctor()
      print(formatChecks(checks))
      return checks.some((check) => check.status === "fail") ? 1 : 0
    }
    case "setup":
      return interactive(() => render(<Setup />))
    case "login":
      return interactive(() => render(<Setup loginOnly />))
    case "logout":
      await signOut()
      return print("Saliste de tu cuenta.")
  }

  const config = readConfig()
  const mode = (
    values.auto ? "auto" : (values.mode ?? config.mode ?? "manual")
  ) as PermissionMode
  if (!["manual", "auto", "plan"].includes(mode)) {
    return fail(`--mode es manual, auto o plan (no «${mode}»).`)
  }
  const folder = values.cwd ?? process.cwd()
  const resume = values.resume ?? (values.continue ? "last" : undefined)
  const prompt = positionals.join(" ").trim()

  if (values.print) {
    const piped = await readStdin()
    const text = [prompt, piped].filter(Boolean).join("\n\n")
    if (!text) return fail('Falta la pregunta: mayo -p "…"')
    return runHeadless({
      prompt: text,
      folder,
      model: values.model,
      mode,
      resume,
      json: values.json ?? false,
      quiet: values.quiet ?? false
    })
  }

  if (!process.stdin.isTTY) {
    return fail('La TUI necesita una terminal. Sin interfaz: mayo -p "…"')
  }
  const modelId = values.model ?? config.model
  if (!modelId) {
    print("Primero elige con qué modelo trabajar.\n")
    await interactive(() => render(<Setup />))
    if (!readConfig().model) return 1
  }
  const resolved = await resolveModel(
    values.model ?? readConfig().model!,
    readConfig()
  )
  if ("error" in resolved) return fail(resolved.error)
  const session = openSession({ folder, mode, resume })
  return interactive(() =>
    render(
      <App
        session={session}
        resolved={resolved}
        config={readConfig()}
        initialPrompt={prompt || undefined}
      />,
      { exitOnCtrlC: false }
    )
  )
}

async function interactive(
  start: () => { waitUntilExit: () => Promise<unknown> }
) {
  await start().waitUntilExit()
  return 0
}

function print(text: string) {
  process.stdout.write(`${text}\n`)
  return 0
}

function fail(text: string) {
  process.stderr.write(`${text}\n`)
  return 1
}

main()
  .then((code) => {
    closeStores()
    process.exitCode = code
    // Los procesos de sh_start y los temporizadores no dejan colgada la salida.
    setTimeout(() => process.exit(code), 100).unref()
  })
  .catch((error: Error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`)
    process.exit(1)
  })
