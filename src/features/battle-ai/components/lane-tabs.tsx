import type { LaneView } from "../types"

const LABELS: Record<LaneView, string> = {
  answer: "Respuesta",
  code: "Código",
  preview: "Vista previa"
}

interface LaneTabsProps {
  views: LaneView[]
  current: LaneView
  onChange: (view: LaneView) => void
  label: string
}

/** Pestañas segmentadas (como las del tema): la elegida es un chip de papel. */
export function LaneTabs({ views, current, onChange, label }: LaneTabsProps) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid w-fit grid-flow-col gap-0.5 rounded-lg bg-muted p-0.5"
    >
      {views.map((view) => (
        <button
          key={view}
          type="button"
          role="tab"
          aria-selected={current === view}
          onClick={() => onChange(view)}
          className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
            current === view
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {LABELS[view]}
        </button>
      ))}
    </div>
  )
}
