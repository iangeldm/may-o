import { ModelMark } from "@/components/models/model-mark"
import { type ModelInfo } from "@/libs/ai/models"
import { formatCost, formatTokens } from "@/libs/format"
import { formatMs, formatSpeed } from "../libs/metrics"
import type { LaneResult, LaneStatus } from "../types"

const STATUS: Partial<Record<LaneStatus, string>> = {
  waiting: "Esperando",
  writing: "Escribiendo",
  stopped: "Detenido",
  error: "Falló"
}

interface ResultsTableProps {
  rows: { model: ModelInfo; color: string; result?: LaneResult }[]
}

/** Las mismas cifras en una tabla, fila por modelo (también la vista accesible de la gráfica). */
export function ResultsTable({ rows }: ResultsTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm tabular-nums">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="py-2 pr-3 font-medium">Modelo</th>
            <th className="py-2 pr-3 font-medium">Total</th>
            <th className="py-2 pr-3 font-medium">Primer token</th>
            <th className="py-2 pr-3 font-medium">Respondiendo</th>
            <th className="py-2 pr-3 font-medium">Velocidad</th>
            <th className="py-2 pr-3 font-medium">Salida</th>
            <th className="py-2 font-medium">Costo</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ model, color, result }) => (
            <tr
              key={model.id}
              className="border-t border-muted"
            >
              <td className="py-2.5 pr-3">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: color }}
                  />
                  <ModelMark
                    modelId={model.id}
                    provider={model.provider}
                  />
                  <span className="max-w-48 truncate font-medium">
                    {model.name}
                  </span>
                </span>
              </td>
              {result && result.status !== "done" ? (
                <td
                  colSpan={6}
                  className={`py-2.5 text-xs font-medium ${result.status === "error" ? "text-destructive" : "text-muted-foreground"}`}
                >
                  {STATUS[result.status] ?? "—"}
                </td>
              ) : (
                <>
                  <Cell value={formatMs(result?.totalMs ?? null)} />
                  <Cell value={formatMs(result?.firstTokenMs ?? null)} />
                  <Cell value={formatMs(result?.respondingMs ?? null)} />
                  <Cell value={formatSpeed(result?.tokensPerSecond ?? null)} />
                  <Cell
                    value={
                      result?.outputTokens == null
                        ? "—"
                        : formatTokens(result.outputTokens)
                    }
                  />
                  <Cell value={costLabel(result?.cost)} />
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cell({ value }: { value: string }) {
  return <td className="py-2.5 pr-3 font-medium">{value}</td>
}

function costLabel(cost: number | null | undefined): string {
  if (cost === undefined) return "—"
  if (cost === null) return "Sin precio"
  return formatCost(cost)
}
