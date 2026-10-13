import { type ToolSet, tool } from "ai"
import { z } from "zod"
import { SUBAGENTS } from "../profiles/profiles"
import type { AgentRuntime } from "../runtime"
import { runSubagent } from "../session/subagent"

/*
 * `task`: delega a un subagente. Con `background: true` el agente sigue y el
 * informe llega después como mensaje (se entrega en el siguiente paso o
 * turno, como un mensaje para encaminar).
 */

export function taskTool(runtime: AgentRuntime): ToolSet {
  return {
    task: tool({
      description:
        "Delega a un subagente y recibe solo su informe: «explorar» recorre archivos para responder una pregunta (solo lee), «investigar» busca en la web y archivos (solo lee), «organizar» crea carpetas y mueve archivos (no borra). Dale un encargo completo y concreto: no ve tu conversación. Hasta 3 a la vez. Con `background: true` sigues trabajando y el informe llega después: no esperes ni preguntes por su avance.",
      inputSchema: z.object({
        agent: z.enum(SUBAGENTS),
        description: z
          .string()
          .min(3)
          .max(80)
          .describe("Qué hace, en 3 a 8 palabras (lo ve la persona)."),
        prompt: z.string().min(10).max(10_000),
        background: z.boolean().default(false)
      }),
      execute: async ({ agent, description, prompt, background }) => {
        if (!background) {
          const { summary, steps } = await runSubagent(runtime, agent, prompt)
          runtime.host.emit({
            type: "subagent.finished",
            profile: agent,
            summary
          })
          return { agente: agent, pasos: steps, informe: summary }
        }
        void runSubagent(runtime, agent, prompt)
          .then(({ summary }) => {
            runtime.store.pushSteer(
              runtime.threadId,
              `<resultado_subagente agente="${agent}" tarea="${description.replaceAll('"', "'")}">\n${summary}\n</resultado_subagente>`
            )
          })
          .catch((error: unknown) => {
            runtime.store.pushSteer(
              runtime.threadId,
              `<resultado_subagente agente="${agent}" tarea="${description.replaceAll('"', "'")}">Falló: ${error instanceof Error ? error.message : String(error)}</resultado_subagente>`
            )
          })
        return {
          agente: agent,
          enSegundoPlano: true,
          nota: "Corre en segundo plano: su informe te llegará como mensaje. Sigue con lo tuyo o termina tu turno."
        }
      }
    })
  }
}
