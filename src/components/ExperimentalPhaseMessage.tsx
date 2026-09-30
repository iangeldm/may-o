import { FlaskConicalIcon } from "lucide-react"
import { SITE } from "@/config/site"

export function ExperimentalPhaseMessage() {
  return (
    <p className="flex items-center justify-center gap-2 bg-warning/10 px-4 py-2 text-center text-xs text-warning sm:text-sm">
      <FlaskConicalIcon
        aria-hidden
        className="size-3.5 shrink-0"
      />
      <span>
        <strong className="whitespace-nowrap">Fase {SITE.brand.phase},</strong>{" "}
        todavía tiene fallos y cambia seguido.
      </span>
    </p>
  )
}
