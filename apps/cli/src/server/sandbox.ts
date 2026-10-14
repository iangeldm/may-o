import {
  DOCKER_DEFAULTS,
  type DockerStatus,
  type ShellBackend,
  dockerShell,
  dockerStatus,
  pruneSandboxes
} from "@may-o/agent"
import { type CliConfig, readConfig } from "../config"

/*
 * La terminal de las personas invitadas en `mayo serve`: sus sh_* corren en
 * un contenedor de Docker que solo ve su carpeta (D8, `dockerShell` del
 * motor). Si Docker no está o la dueña lo apagó, siguen sin terminal.
 *
 * Se mira una vez al arrancar (`prepareSandbox`, en `serve` y `gateway`);
 * sin eso (las pruebas) no hay sandbox.
 */

export type SandboxSettings = NonNullable<
  NonNullable<CliConfig["serve"]>["sandbox"]
>

export type SandboxState =
  | { backend: "off"; reason: string }
  | { backend: "unavailable"; reason: string }
  | { backend: "docker"; version: string; settings: SandboxSettings }

let state: SandboxState = {
  backend: "off",
  reason: "Sin revisar (solo `mayo serve` y `mayo gateway` lo revisan)."
}

/** Lo que dice la configuración (y `MAYO_SANDBOX=off|docker`). */
export function sandboxSettings(config: CliConfig = readConfig()) {
  const settings: SandboxSettings = config.serve?.sandbox ?? {}
  const forced = process.env.MAYO_SANDBOX
  const backend =
    forced === "off" || forced === "docker"
      ? forced
      : (settings.backend ?? "docker")
  return { ...settings, backend }
}

/** ¿Hay Docker para las invitadas? (la configuración + si responde). */
export async function checkSandbox(
  config: CliConfig = readConfig()
): Promise<SandboxState> {
  const settings = sandboxSettings(config)
  if (settings.backend === "off") {
    return {
      backend: "off",
      reason: "Apagado en la configuración (serve.sandbox.backend = off)."
    }
  }
  const status: DockerStatus = await dockerStatus(settings.program)
  return status.ok
    ? { backend: "docker", version: status.version, settings }
    : { backend: "unavailable", reason: status.error }
}

/** Al arrancar: revisa Docker y borra contenedores de una corrida anterior. */
export async function prepareSandbox(options: { prune?: boolean } = {}) {
  state = await checkSandbox()
  if (state.backend === "docker" && options.prune) {
    await pruneSandboxes(DOCKER_DEFAULTS.scope, state.settings.program)
  }
  return state
}

export function sandboxState(): SandboxState {
  return state
}

/** La terminal aislada de una invitada (o `null`: sigue sin terminal). */
export function guestShell(userId: string, root: string): ShellBackend | null {
  if (state.backend !== "docker") return null
  const { settings } = state
  return dockerShell({
    root,
    key: userId,
    image: settings.image,
    network: settings.network,
    cpus: settings.cpus,
    memory: settings.memory,
    pids: settings.pids,
    program: settings.program,
    idleMs: settings.idleMinutes ? settings.idleMinutes * 60_000 : undefined
  })
}

/** Una línea para `mayo serve` y `mayo doctor`. */
export function describeSandbox(current: SandboxState = state): string {
  if (current.backend !== "docker") {
    return `Las invitadas no tienen terminal: ${current.reason}`
  }
  const { settings } = current
  const network = settings.network ?? DOCKER_DEFAULTS.network
  return `Docker ${current.version}: las invitadas corren comandos en ${settings.image ?? DOCKER_DEFAULTS.image} (solo su carpeta, red ${network === "none" ? "apagada" : network}, ${settings.cpus ?? DOCKER_DEFAULTS.cpus} CPU, ${settings.memory ?? DOCKER_DEFAULTS.memory}).`
}
