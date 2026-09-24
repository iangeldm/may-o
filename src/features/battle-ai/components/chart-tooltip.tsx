import { formatCost, formatTokens } from "@/libs/format"
import { type HoverItem, speedAt, stateAt } from "../libs/chart"
import { formatMs } from "../libs/metrics"

/**
 * El cuadro que sigue al mouse sobre la gráfica: para cada modelo en ese
 * instante, si esperaba, escribía o terminó y, si ya escribía, sus tokens,
 * costo y velocidad (`~` = aproximado).
 */
export function ChartTooltip({
  t,
  items,
  side
}: {
  /** El instante, en ms desde el inicio. */
  t: number
  items: HoverItem[]
  /** Dónde se pega el cuadro (en px desde el borde de la gráfica). */
  side: { left: number } | { right: number }
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-2 z-10 w-60 rounded-xl bg-background p-3 text-xs shadow-md"
      style={side}
    >
      <p className="mb-2 font-medium text-muted-foreground tabular-nums">
        A los {formatMs(t)}
      </p>
      <ul className="flex flex-col gap-2">
        {items.map((item) => {
          const state = stateAt(item)
          const showsFigures = state === "escribiendo" || state === "terminó"
          const cost =
            item.point.cost === null
              ? "sin precio"
              : formatCost(item.point.cost)

          return (
            <li key={item.id}>
              <p className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: item.color }}
                />
                <span className="min-w-0 flex-1 truncate font-medium">
                  {item.name}
                </span>
                <span className="text-muted-foreground">{state}</span>
              </p>
              {showsFigures && (
                <p className="ml-3.5 text-muted-foreground tabular-nums">
                  {item.point.estimated ? "~" : ""}
                  {formatTokens(item.point.tokens)} tokens · {cost} ·{" "}
                  {speedAt(item)}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
