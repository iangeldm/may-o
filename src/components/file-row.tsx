import type { ReactNode } from "react"

/** El botón "Descargar" de la fila (con su flecha si abre un menú). */
export const DOWNLOAD_BUTTON =
  "flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-background px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60 aria-expanded:bg-muted"

interface FileRowProps {
  /** El ícono en la hoja de la miniatura (o un spinner mientras se crea). */
  icon: ReactNode
  title: string
  /** "Documento · PDF", "Código · HTML" o "Creando…". */
  caption: string
  /** El botón de la derecha ("Descargar"). */
  action?: ReactNode
  /** Con `onOpen`, tocar la fila la abre (los artefactos, en el panel). */
  onOpen?: () => void
  active?: boolean
  error?: string
  className?: string
}

/**
 * Un archivo en la conversación, igual para los artefactos y los documentos
 * que envías: dos hojas en miniatura, el nombre, qué es y "Descargar".
 */
export function FileRow({
  icon,
  title,
  caption,
  action,
  onOpen,
  active = false,
  error,
  className = ""
}: FileRowProps) {
  const body = (
    <>
      <FileThumb>{icon}</FileThumb>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {caption}
        </span>
      </span>
    </>
  )

  return (
    <div className={`flex max-w-xl flex-col gap-1 ${className}`}>
      <div
        className={`flex items-center gap-3 rounded-xl p-2 pr-3 transition-colors ${
          active ? "bg-muted" : "bg-sidebar hover:bg-muted/70"
        }`}
      >
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-pressed={active}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            {body}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
        )}
        {action}
      </div>
      {error && <p className="px-2 text-xs text-destructive">{error}</p>}
    </div>
  )
}

// Una hoja sobre otra: el archivo en miniatura.
function FileThumb({ children }: { children: ReactNode }) {
  return (
    <span className="relative grid h-12 w-14 shrink-0 place-items-center rounded-lg bg-background">
      <span className="absolute top-2 left-3 h-9 w-7 rounded-md bg-muted/60" />
      <span className="relative grid h-9 w-7 translate-x-1 -translate-y-0.5 place-items-center rounded-md bg-muted text-muted-foreground">
        {children}
      </span>
    </span>
  )
}
