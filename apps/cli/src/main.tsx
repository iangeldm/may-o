import { render } from "ink"
import { parseArgs } from "node:util"
import { closeStores } from "@may-o/agent"
import { signOut, startBrowserLogin } from "./account"
import { runAcp } from "./acp/agent"
import {
  checkServer,
  localBackend,
  readServerToken,
  remoteBackend
} from "./backend"
import { PROFILE_NAME, type PermissionMode, readConfig } from "./config"
import { fixInstall, formatChecks, runDoctor } from "./doctor"
import { gatewayCommand } from "./gateway/cli"
import { readStdin, runHeadless } from "./headless"
import { importCommand } from "./import"
import { insightsCommand } from "./insights"
import { resolveModel } from "./models"
import {
  backupCommand,
  connectCommand,
  disconnectCommand,
  findServer,
  logsCommand,
  restoreCommand,
  serversCommand,
  serviceCommandLine,
  supervise
} from "./ops"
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
 *   mayo connect | servers | logs | backup | restore | service   el servidor
 */

const HELP = `mayo ${__MAYO_VERSION__} — el agente de May-O en la terminal

Uso:
  mayo [pregunta]            abre la TUI (con una primera pregunta, opcional)
  mayo -p "pregunta"         responde sin interfaz (también lee de una tubería)
  mayo setup                 abre la TUI en /providers (tu cuenta, tus claves o un modelo local)
  mayo login | logout        entra con el navegador (un código, sirve por SSH) o sal de tu cuenta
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

Servidor:
  mayo connect <url> [--name n]   conéctate a un mayo serve (el token por stdin o pegado)
  mayo servers | disconnect <n>   los servidores guardados
  mayo --server <n>               abre la TUI trabajando en ese servidor
  mayo logs [serve|gateway]       registros (-f sigue, --level warn, --since 1h)
  mayo backup [list] [--name n]   copia de configuración y datos (SQLite seguro)
  mayo restore <respaldo> [--apply]
  mayo service install|status|uninstall [serve|gateway]
                                  que arranque con el equipo y vuelva si se cae
  mayo doctor --fix               arregla lo seguro (carpetas, permisos, archivos rotos)

Opciones:
  -p, --print               sin interfaz: la respuesta por stdout
  -c, --continue            sigue la última conversación de esta carpeta
  -r, --resume <id>         sigue esa conversación
  -m, --model <id>          proveedor:modelo para esta vez
      --mode <modo>         manual (pregunta), auto (solo lo peligroso) o plan
      --auto                igual que --mode auto
  -C, --cwd <carpeta>       trabaja en otra carpeta
  -P, --profile <nombre>    usa ese perfil (otro agente con su memoria y conversaciones)
  -S, --server <nombre>     trabaja en un mayo serve guardado (mayo connect)
      --safe-mode           sin instrucciones, comandos ni agentes propios (si algo falla)
      --host, --port        con serve: dónde escucha (127.0.0.1:4747)
      --cors <origen>       con serve: una web que puede llamar a la API (repetible; o MAYO_CORS)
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
      cors: { type: "string", multiple: true },
      admin: { type: "boolean" },
      yes: { type: "boolean", short: "y" },
      since: { type: "string" },
      limit: { type: "string" },
      server: { type: "string", short: "S" },
      name: { type: "string" },
      follow: { type: "boolean", short: "f" },
      level: { type: "string" },
      lines: { type: "string", short: "n" },
      apply: { type: "boolean" },
      fix: { type: "boolean" },
      "safe-mode": { type: "boolean" },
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
  // Para cuando algo falla: el motor sin lo propio (instrucciones, comandos, agentes).
  if (values["safe-mode"]) process.env.MAYO_SAFE_MODE = "1"
  if (values.help) return print(HELP)
  if (values.version) return print(__MAYO_VERSION__)

  const [command, sub, name] = positionals
  switch (command) {
    case "acp":
      // Corre hasta que el editor cierre stdin; stdout es solo del protocolo.
      return runAcp(__MAYO_VERSION__)
    case "serve":
      if (values.cors?.length) {
        process.env.MAYO_CORS = [process.env.MAYO_CORS, ...values.cors]
          .filter(Boolean)
          .join(",")
      }
      try {
        await serve(__MAYO_VERSION__, {
          host: values.host,
          port: values.port ? Number(values.port) : undefined
        })
      } catch (error) {
        // 78: la configuración está mal; el servicio no reintenta.
        return fail((error as Error).message, CONFIG_EXIT)
      }
      return 0
    case "gateway": {
      try {
        return await gatewayCommand(positionals.slice(1), {
          quiet: values.quiet,
          readStdin
        })
      } catch (error) {
        return fail((error as Error).message, CONFIG_EXIT)
      }
    }
    case "connect":
      return connectCommand(sub, { name: values.name, readSecret })
    case "servers":
      return serversCommand()
    case "disconnect":
      return disconnectCommand(sub)
    case "logs":
      return logsCommand(sub, {
        follow: values.follow,
        level: values.level,
        since: values.since,
        lines: values.lines
      })
    case "backup":
      return backupCommand(sub, values.name)
    case "restore":
      return restoreCommand(sub, values.apply ?? false)
    case "service":
      return serviceCommandLine(sub, name)
    case "supervise":
      return supervise(sub)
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
      if (values.fix) print(`${fixInstall().join("\n")}\n`)
      const checks = await runDoctor()
      print(formatChecks(checks))
      return checks.some((check) => check.status === "fail") ? 1 : 0
    }
    case "setup":
      return tui({ values, positionals: [], dialog: "providers" })
    case "login":
      return login()
    case "logout":
      await signOut()
      return print("Saliste de tu cuenta.")
  }

  return tui({ values, positionals })
}

type Values = Record<string, string | boolean | string[] | undefined>

/** La TUI (o `mayo -p` sin interfaz). Nunca pide una clave antes de abrir. */
async function tui({
  values,
  positionals,
  dialog
}: {
  values: Values
  positionals: string[]
  dialog?: "providers" | "login"
}): Promise<number> {
  const config = readConfig()
  const mode = (
    values.auto ? "auto" : (values.mode ?? config.mode ?? "manual")
  ) as PermissionMode
  if (!["manual", "auto", "plan"].includes(mode)) {
    return fail(`--mode es manual, auto o plan (no «${mode}»).`)
  }
  const folder = (values.cwd as string | undefined) ?? process.cwd()
  const resume =
    (values.resume as string | undefined) ??
    (values.continue ? "last" : undefined)
  const prompt = positionals.join(" ").trim()
  const modelId = (values.model as string | undefined) ?? config.model

  if (values.print) {
    const piped = await readStdin()
    const text = [prompt, piped].filter(Boolean).join("\n\n")
    if (!text) return fail('Falta la pregunta: mayo -p "…"')
    return runHeadless({
      prompt: text,
      folder,
      model: values.model as string | undefined,
      mode,
      resume,
      json: Boolean(values.json),
      quiet: Boolean(values.quiet)
    })
  }

  if (!process.stdin.isTTY) {
    return fail('La TUI necesita una terminal. Sin interfaz: mayo -p "…"')
  }
  const renderOptions = {
    exitOnCtrlC: false,
    alternateScreen: true,
    // Sin render incremental: con un diálogo (posición absoluta) encima de una
    // conversación que cambia de alto, el diff por líneas dejaba cortes. MAYO_INCREMENTAL=1
    // lo vuelve a activar.
    incrementalRendering: process.env.MAYO_INCREMENTAL === "1",
    // Si la terminal habla el teclado kitty (Windows Terminal reciente,
    // kitty, WezTerm, Ghostty, iTerm2…), ctrl+m, ctrl+j y shift+Enter dejan
    // de llegar como Enter. Si no, Ink no hace nada (pregunta y espera 200 ms).
    kittyKeyboard: { mode: "auto" as const }
  }

  // En un `mayo serve` guardado (mayo connect).
  if (values.server) {
    const server = findServer(String(values.server))
    if (!server)
      return fail(
        `No conozco «${values.server}». Mira mayo servers o conéctate con mayo connect <url>.`
      )
    const token = await readServerToken(server.url)
    if (!token) return fail(`Falta el token: mayo connect ${server.url}`)
    try {
      const who = await checkServer(server.url, token)
      const backend = await remoteBackend(server, {
        mode,
        threadId: resume && resume !== "last" ? resume : undefined
      })
      return interactive(() =>
        render(
          <App
            backend={backend}
            resolved={null}
            remoteModel={who.model}
            config={config}
            initialPrompt={prompt || undefined}
          />,
          renderOptions
        )
      )
    } catch (error) {
      return fail((error as Error).message)
    }
  }

  // Sin modelo, o si el guardado ya no sirve, la TUI abre igual y ofrece conectar.
  const resolved = modelId ? await resolveModel(modelId, config) : null
  const session = openSession({ folder, mode, resume })
  return interactive(() =>
    render(
      <App
        backend={localBackend(session)}
        resolved={resolved && !("error" in resolved) ? resolved : null}
        modelError={
          resolved && "error" in resolved ? resolved.error : undefined
        }
        config={config}
        initialPrompt={prompt || undefined}
        initialDialog={dialog}
      />,
      renderOptions
    )
  )
}

/** `mayo login`: el código y la dirección en la terminal; se espera a que autorices. */
async function login(): Promise<number> {
  try {
    const started = await startBrowserLogin()
    print(
      [
        "Entra con tu cuenta de May-O en el navegador.",
        "",
        `  Código:     ${started.userCode}`,
        `  Dirección:  ${started.url}`,
        "",
        "Si no se abrió solo, abre la dirección (también desde otro equipo).",
        "Esperando que autorices… (ctrl+c cancela)"
      ].join("\n")
    )
    const session = await started.done
    return print(
      `Listo${session.user?.email ? `: entraste como ${session.user.email}` : ""}. Escribe \`mayo\` para empezar.`
    )
  } catch (error) {
    return fail((error as Error).message)
  }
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

/** El servicio no reintenta con este código (`mayo supervise`, systemd). */
const CONFIG_EXIT = 78

function fail(text: string, code = 1) {
  process.stderr.write(`${text}\n`)
  return code
}

/** Un secreto: de una tubería (`echo TOKEN | mayo connect …`) o pegado sin mostrarse. */
async function readSecret(label: string): Promise<string> {
  if (!process.stdin.isTTY) return readStdin()
  process.stdout.write(label)
  return new Promise((resolve) => {
    let value = ""
    process.stdin.setRawMode(true)
    process.stdin.resume()
    const done = (text: string) => {
      process.stdin.setRawMode(false)
      process.stdin.pause()
      process.stdin.off("data", onData)
      process.stdout.write("\n")
      resolve(text)
    }
    const onData = (chunk: Buffer) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\r" || char === "\n") return done(value)
        if (char === "\u0003") return done("")
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1)
        else value += char
      }
    }
    process.stdin.on("data", onData)
  })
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
