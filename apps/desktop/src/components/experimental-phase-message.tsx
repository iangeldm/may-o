import { FlaskConicalIcon } from "lucide-react"
import { SITE } from "@/config/site"

/**
 * La barra de "Fase experimental" (landing y chat); en otra fase no se ve. En
 * el escritorio la reemplaza la insignia del sidebar (arriba va la barra de título).
 */
export function ExperimentalPhaseMessage() {
  if (SITE.brand.phase !== "experimental") return null

  return (
    <p className="flex items-center justify-center gap-2 bg-warning/10 px-4 py-2 text-center text-xs text-warning sm:text-sm desktop:hidden">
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
