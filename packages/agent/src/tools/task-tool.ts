import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { type CustomAgent, listCustomAgents } from "../custom/agents"
import { ToolError } from "../errors"
import { SUBAGENTS, type SubagentId } from "../profiles/profiles"
import type { AgentRuntime } from "../runtime"
import { runSubagent } from "../session/subagent"

/*
 * `task`: delega a un subagente (los de May-O o los propios de
 * `.mayo/agents/`). Con `background: true` el agente sigue y el informe llega
 * después como mensaje (se entrega en el siguiente paso o turno, como un
 * mensaje para encaminar).
 */

const BUILT_IN =
  "«explorar» recorre archivos para responder una pregunta (solo lee), «investigar» busca en la web y archivos (solo lee), «organizar» crea carpetas y mueve archivos (no borra)"

export function taskTool(runtime: AgentRuntime): ToolSet {
  const { host } = runtime
  const custom = listCustomAgents(host.dataDir, host.workspace)
  const own = custom.length
    ? ` Agentes propios: ${custom.map((agent) => `«${agent.name}» ${agent.description}`).join("; ")}.`
    : ""
  const find = (name: string): SubagentId | CustomAgent => {
    const wanted = name.trim().toLowerCase()
    if ((SUBAGENTS as readonly string[]).includes(wanted)) {
      return wanted as SubagentId
    }
    const agent = custom.find((item) => item.name === wanted)
    if (agent) return agent
    throw new ToolError(
      `No hay un agente «${name}». Elige uno de: ${[...SUBAGENTS, ...custom.map((item) => item.name)].join(", ")}.`
    )
  }

  return {
    task: tool({
      description: `Delega a un subagente y recibe solo su informe: ${BUILT_IN}.${own} Dale un encargo completo y concreto: no ve tu conversación. Hasta 3 a la vez. Con \`background: true\` sigues trabajando y el informe llega después: no esperes ni preguntes por su avance.`,
      inputSchema: z.object({
        agent: z
          .string()
          .min(1)
          .max(48)
          .describe(
            `Uno de: ${[...SUBAGENTS, ...custom.map((agent) => agent.name)].join(", ")}`
          ),
        description: z
          .string()
          .min(3)
          .max(80)
          .describe("Qué hace, en 3 a 8 palabras (lo ve la persona)."),
        prompt: z.string().min(10).max(10_000),
        background: z.boolean().default(false)
      }),
      execute: async ({ agent: name, description, prompt, background }) => {
        const agent = find(name)
        const label = typeof agent === "string" ? agent : agent.name
        if (!background) {
          const { summary, steps } = await runSubagent(runtime, agent, prompt)
          runtime.host.emit({
            type: "subagent.finished",
            profile: label,
            summary
          })
          return { agente: label, pasos: steps, informe: summary }
        }
        const tag = `<resultado_subagente agente="${label}" tarea="${description.replaceAll('"', "'")}">`
        void runSubagent(runtime, agent, prompt)
          .then(({ summary }) => {
            runtime.store.pushSteer(
              runtime.threadId,
              `${tag}\n${summary}\n</resultado_subagente>`
            )
          })
          .catch((error: unknown) => {
            runtime.store.pushSteer(
              runtime.threadId,
              `${tag}Falló: ${error instanceof Error ? error.message : String(error)}</resultado_subagente>`
            )
          })
        return {
          agente: label,
          enSegundoPlano: true,
          nota: "Corre en segundo plano: su informe te llegará como mensaje. Sigue con lo tuyo o termina tu turno."
        }
      }
    })
  }
}
