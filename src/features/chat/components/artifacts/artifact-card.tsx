import { AppWindowIcon, FileTextIcon, LoaderCircleIcon } from "lucide-react"
import type { Artifact } from "../../libs/artifacts"

// Qué es, en la tarjeta y en el panel.
export const ARTIFACT_KINDS = {
  html: { label: "Página web", Icon: AppWindowIcon },
  markdown: { label: "Documento", Icon: FileTextIcon }
}

/** El artefacto dentro del mensaje: al hacer clic se abre en el panel. */
export function ArtifactCard({
  artifact,
  active,
  onOpen
}: {
  artifact: Artifact
  active: boolean
  onOpen: () => void
}) {
  const { label, Icon } = ARTIFACT_KINDS[artifact.type]

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-pressed={active}
      className={`flex w-full max-w-md items-center gap-3 rounded-xl p-3 text-left transition-colors hover:bg-muted ${
        active ? "bg-muted" : "bg-sidebar"
      }`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground">
        {artifact.complete ? (
          <Icon className="size-5" />
        ) : (
          <LoaderCircleIcon className="size-5 animate-spin" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{artifact.title}</span>
        <span className="text-xs text-muted-foreground">
          {label} ·{" "}
          {!artifact.complete ? "Creando…" : active ? "Abierto" : "Abrir"}
        </span>
      </span>
    </button>
  )
}
