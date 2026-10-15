import { render } from "ink"
import { parseArgs } from "node:util"
import { closeStores } from "@may-o/agent"
import { signOut } from "./account"
import { runAcp } from "./acp/agent"
import { PROFILE_NAME, type PermissionMode, readConfig } from "./config"
import { formatChecks, runDoctor } from "./doctor"
import { gatewayCommand } from "./gateway/cli"
import { readStdin, runHeadless } from "./headless"
import { importCommand } from "./import"
import { insightsCommand } from "./insights"
import { resolveModel } from "./models"
import { profilesCommand } from "./profiles"
import { serve } from "./server/serve"
import {
  addUser,
  listUsers,
  removeUser,
  rotateToken,
  userRoot
} from "./server/users"
import { openSession } from "./session"
import { skillsCommand } from "./skills"
import { App } from "./tui/app"
import { Setup } from "./tui/setup"

/*
 * `mayo`: el agente de May-O en la terminal.
 *
 *   mayo [pregunta]        la TUI (con una primera pregunta, opcional)
 *   mayo -p "…"            sin interfaz: la respuesta por stdout
 *   mayo -c                sigue la última conversación de esta carpeta
 *   mayo setup | login | logout | doctor
 *   mayo skills …          el Skills Hub (instalar skills de GitHub)
 *   mayo import …          traer conversaciones y memoria de otros agentes
 *   mayo insights [días]   cómo se ha usado (conversaciones, modelos, tokens)
 *   mayo profiles …        varios agentes aislados (`--profile <nombre>`)
 *   mayo acp               dentro de un editor (Agent Client Protocol)
 */

const HELP = `mayo ${__MAYO_VERSION__} — el agente de May-O en la terminal

Uso:
  mayo [pregunta]            abre la TUI (con una primera pregunta, opcional)
  mayo -p "pregunta"         responde sin interfaz (también lee de una tubería)
  mayo setup                 elige el modelo (clave propia, local o tu cuenta)
  mayo login | logout        entra o sal de tu cuenta de May-O
  mayo doctor                revisa la instalación
  mayo acp                   el agente para editores con ACP (Zed, JetBrains…), por stdin/stdout
  mayo serve                 la API para conectarse desde afuera (HTTP + SSE)
  mayo gateway               los canales del servidor: Telegram, WhatsApp, Discord, Slack, correo
                             (mayo gateway status · <canal> token|config: configurarlos)
  mayo users add <nombre> [--admin] | list | remove <nombre> | token <nombre>
  mayo skills [browse|install|update|remove] …
                             el Skills Hub: skills de GitHub revisadas y con procedencia
  mayo insights [días]       conversaciones, modelos, tokens y herramientas de los últimos días
  mayo profiles [create <nombre> [--from <otro>] | remove <nombre>]
                             agentes aislados: cada uno con su modelo, memoria y conversaciones
  mayo import [claude-code|codex|opencode|memory|instructions] …
                             trae conversaciones, memoria e instrucciones de otros agentes

Opciones:
  -p, --print               sin interfaz: la respuesta por stdout
  -c, --continue            sigue la última conversación de esta carpeta
  -r, --resume <id>         sigue esa conversación
  -m, --model <id>          proveedor:modelo para esta vez
      --mode <modo>         manual (pregunta), auto (solo lo peligroso) o plan
      --auto                igual que --mode auto
  -C, --cwd <carpeta>       trabaja en otra carpeta
  -P, --profile <nombre>    usa ese perfil (otro agente con su memoria y conversaciones)
      --host, --port        con serve: dónde escucha (127.0.0.1:4747)
      --admin               con users add: la dueña (sin jaula, con terminal)
      --json                con -p: una línea JSON al final
  -y, --yes                 con skills install/update: acepta las de «precaución»
      --since <días>        con import: solo las sesiones de esos últimos días
      --limit <n>           con import: como mucho tantas sesiones (200)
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
      profile: { type: "string", short: "P" },
      from: { type: "string" },
      json: { type: "boolean" },
      quiet: { type: "boolean", short: "q" },
      host: { type: "string" },
      port: { type: "string" },
      admin: { type: "boolean" },
      yes: { type: "boolean", short: "y" },
      since: { type: "string" },
      limit: { type: "string" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" }
    }
  })

  if (values.profile !== undefined) {
    const name = values.profile.trim().toLowerCase()
    if (!PROFILE_NAME.test(name)) {
      process.stderr.write(
        "El perfil va en minúsculas, números y guiones: --profile trabajo\n"
      )
      return 1
    }
    // Todo lo que lee mayoHome() (config, datos, AGENTS.md) usa este perfil.
    process.env.MAYO_PROFILE = name
  }
  if (values.help) return print(HELP)
  if (values.version) return print(__MAYO_VERSION__)

  const [command, sub, name] = positionals
  switch (command) {
    case "acp":
      // Corre hasta que el editor cierre stdin; stdout es solo del protocolo.
      return runAcp(__MAYO_VERSION__)
    case "serve":
      await serve(__MAYO_VERSION__, {
        host: values.host,
        port: values.port ? Number(values.port) : undefined
      })
      return 0
    case "gateway":
      return gatewayCommand(positionals.slice(1), {
        quiet: values.quiet,
        readStdin
      })
    case "skills":
      return skillsCommand(positionals.slice(1), { yes: values.yes })
    case "insights":
      return insightsCommand(sub)
    case "profiles":
      return profilesCommand(positionals.slice(1), { from: values.from })
    case "import":
      return importCommand(positionals.slice(1), {
        since: values.since,
        limit: values.limit,
        readStdin
      })
    case "users":
      return users(sub, name, values.admin ?? false)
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

function users(
  sub: string | undefined,
  name: string | undefined,
  admin: boolean
) {
  switch (sub) {
    case "list": {
      const all = listUsers()
      if (all.length === 0)
        return print("Nadie todavía: mayo users add <nombre> --admin")
      return print(
        all
          .map(
            (user) =>
              `${user.name.padEnd(20)} ${user.role.padEnd(6)} ${user.createdAt.slice(0, 10)}`
          )
          .join("\n")
      )
    }
    case "add": {
      if (!name) return fail("mayo users add <nombre> [--admin]")
      const first = listUsers().length === 0
      const { user, token } = addUser(name, admin || first ? "admin" : "user")
      return print(
        [
          `${user.name} (${user.role}${first && !admin ? ", la primera persona es la dueña" : ""})`,
          `Token (guárdalo: no se vuelve a mostrar):`,
          token
        ].join("\n")
      )
    }
    case "token": {
      if (!name) return fail("mayo users token <nombre>")
      const { token } = rotateToken(name)
      return print(
        `Token nuevo de ${name} (el anterior ya no sirve):\n${token}`
      )
    }
    case "remove": {
      if (!name) return fail("mayo users remove <nombre>")
      const user = removeUser(name)
      return print(
        `Quité a ${user.name}. Sus archivos siguen en ${userRoot(user.id)}.`
      )
    }
    default:
      return fail(
        "mayo users add <nombre> [--admin] | list | remove <nombre> | token <nombre>"
      )
  }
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
    // MAYO_DEBUG=1 para ver de dónde vino.
    const detail = process.env.MAYO_DEBUG ? error.stack : null
    process.stderr.write(`${detail ?? error.message}\n`)
    process.exit(1)
  })
