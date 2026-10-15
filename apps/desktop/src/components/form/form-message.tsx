import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon
} from "lucide-react"
import type { ActionResult } from "@/types/action-result"

const TONES = {
  error: {
    icon: CircleAlertIcon,
    className: "bg-destructive/10 text-destructive"
  },
  warning: { icon: TriangleAlertIcon, className: "bg-warning/12 text-warning" },
  message: { icon: CircleCheckIcon, className: "bg-success/10 text-success" },
  info: { icon: InfoIcon, className: "bg-info/10 text-info" }
}

/** Muestra el resultado de una action con su color: error, advertencia, éxito o info. */
export function FormMessage({
  result,
  className = ""
}: {
  result: ActionResult
  className?: string
}) {
  const tone = (["error", "warning", "message", "info"] as const).find(
    (key) => result[key]
  )
  if (!tone) return null

  const { icon: Icon, className: toneClass } = TONES[tone]

  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${toneClass} ${className}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      {result[tone]}
    </p>
  )
}
