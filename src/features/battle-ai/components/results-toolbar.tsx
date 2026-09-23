import { Link2Icon, Link2OffIcon } from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from "@/components/ui/tooltip"
import type { LaneStatus, LaneView } from "../types"
import { LaneTabs } from "./lane-tabs"

interface ResultsToolbarProps {
  view: LaneView
  onViewChange: (view: LaneView) => void
  syncScroll: boolean
  onSyncScrollChange: (value: boolean) => void
  /** Cada modelo de la ronda con su color y cómo va. */
  lanes: { id: string; name: string; color: string; status: LaneStatus }[]
}

/**
 * Controles de todas las cards: qué se ve, el scroll enlazado (un botón que
 * se queda en tinta mientras está activo) y cuántos terminaron, con un
 * segmento por modelo que se llena de su color al terminar (rojo si falló).
 */
export function ResultsToolbar({
  view,
  onViewChange,
  syncScroll,
  onSyncScrollChange,
  lanes
}: ResultsToolbarProps) {
  const finished = lanes.filter(
    (lane) => lane.status !== "waiting" && lane.status !== "writing"
  ).length

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 px-2">
      <LaneTabs
        views={["answer", "code", "preview"]}
        current={view}
        onChange={onViewChange}
        label="Qué mostrar en todas las cards"
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-pressed={syncScroll}
            aria-label="Mover todas las cards a la vez"
            onClick={() => onSyncScrollChange(!syncScroll)}
            className={`grid size-8 place-items-center rounded-lg transition-colors ${
              syncScroll
                ? "bg-foreground text-background"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {syncScroll ? (
              <Link2Icon className="size-4" />
            ) : (
              <Link2OffIcon className="size-4" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {syncScroll
            ? "Scroll enlazado: todas las cards se mueven juntas"
            : "Scroll suelto: cada card se mueve sola"}
        </TooltipContent>
      </Tooltip>

      {lanes.length > 0 && (
        <div className="ml-auto flex items-center gap-2">
          <ol
            aria-label="Cómo va cada modelo"
            className="flex gap-1"
          >
            {lanes.map((lane) => (
              <li
                key={lane.id}
                title={lane.name}
                className={`h-1.5 w-5 rounded-full ${lane.status === "error" ? "bg-destructive" : "bg-muted"}`}
                style={
                  lane.status === "done"
                    ? { background: lane.color }
                    : undefined
                }
              >
                <span className="sr-only">
                  {lane.name}: {laneLabel(lane.status)}
                </span>
              </li>
            ))}
          </ol>
          <p
            aria-live="polite"
            className="text-xs font-medium text-muted-foreground tabular-nums"
          >
            {finished}/{lanes.length}
          </p>
        </div>
      )}
    </div>
  )
}

function laneLabel(status: LaneStatus): string {
  if (status === "done") return "terminó"
  if (status === "error") return "falló"
  if (status === "stopped") return "detenido"
  return "sigue"
}
