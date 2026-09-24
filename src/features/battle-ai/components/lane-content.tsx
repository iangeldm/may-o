import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react"
import { Markdown } from "@/components/markdown"
import { type CodeBlocks, buildPreview } from "../libs/preview"
import { withScrollBridge } from "../libs/scroll-sync"
import type { LaneStatus, LaneView } from "../types"

interface LaneContentProps {
  view: LaneView
  text: string
  /** Solo los bloques de código, listos como Markdown. */
  code: string
  blocks: CodeBlocks
  error?: string
  warning?: string | null
  status: LaneStatus
  onRetry?: () => void
}

/**
 * Lo que se ve de un modelo, sin marcos propios: su página (iframe con
 * `sandbox="allow-scripts"`: corre pero no puede leer la app), su código o la
 * respuesta completa. Si falló sin escribir, el motivo al centro y
 * Reintentar; si falló a la mitad o puede estar incompleta, lo escrito se
 * conserva con un aviso encima.
 */
export function LaneContent({
  view,
  text,
  code,
  blocks,
  error,
  warning,
  status,
  onRetry
}: LaneContentProps) {
  if (error && !text) {
    return (
      <div
        role="alert"
        className="flex h-full flex-col items-center justify-center gap-3 px-4 py-8 text-center"
      >
        <TriangleAlertIcon className="size-5 text-destructive" />
        <p className="max-w-sm text-sm font-medium text-destructive">{error}</p>
        {onRetry && <RetryButton onRetry={onRetry} />}
      </div>
    )
  }
  if (!text) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">{emptyMessage(status)}</p>
        {status === "stopped" && onRetry && <RetryButton onRetry={onRetry} />}
      </div>
    )
  }
  const notice = error ?? warning
  if (notice) {
    return (
      <div className="flex h-full flex-col gap-3">
        <p
          role="alert"
          className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
            error
              ? "bg-destructive/10 text-destructive"
              : "bg-warning/10 text-warning"
          }`}
        >
          <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
          {notice}
        </p>
        <LaneResult
          view={view}
          text={text}
          code={code}
          blocks={blocks}
          status={status}
        />
      </div>
    )
  }
  return (
    <LaneResult
      view={view}
      text={text}
      code={code}
      blocks={blocks}
      status={status}
    />
  )
}

/** La página, el código o la respuesta. */
function LaneResult({
  view,
  text,
  code,
  blocks,
  status
}: {
  view: LaneView
  text: string
  code: string
  blocks: CodeBlocks
  status: LaneStatus
}) {
  if (view === "preview") {
    return (
      <iframe
        title="Vista previa"
        sandbox="allow-scripts"
        data-scroll-bridge
        srcDoc={withScrollBridge(buildPreview(blocks))}
        className="size-full rounded-xl bg-white"
      />
    )
  }
  return (
    <Markdown
      text={view === "code" && code ? code : text}
      isWriting={status === "writing"}
    />
  )
}

function emptyMessage(status: LaneStatus): string {
  if (status === "idle") return "Escribe el reto y pulsa Pelear."
  if (status === "stopped") return "Se detuvo antes de responder."
  return "La respuesta aparece aquí en cuanto empiece a escribir."
}

function RetryButton({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="flex h-9 items-center gap-2 rounded-lg bg-muted px-3 text-sm font-medium transition-colors hover:bg-muted/70"
    >
      <RotateCcwIcon className="size-4" />
      Reintentar
    </button>
  )
}
