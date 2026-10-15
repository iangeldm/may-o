import { DownloadIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { cn } from "@/libs/utils"

/** Descargar la app de escritorio (la última versión en GitHub). */
export function DownloadCta({
  variant = "ghost",
  className
}: {
  /** "solid": la acción de la sección; "ghost": la secundaria junto a "Probar el chat". */
  variant?: "solid" | "ghost"
  className?: string
}) {
  return (
    <a
      href={SITE.site.desktopDownload}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "group inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-base font-medium transition-[opacity,transform,background-color,color] duration-200 active:scale-[0.98]",
        variant === "solid"
          ? "bg-foreground text-background hover:opacity-85"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
        className
      )}
    >
      <DownloadIcon
        aria-hidden
        className="size-4 transition-transform duration-200 group-hover:translate-y-0.5"
      />
      Descargar para escritorio
    </a>
  )
}
