import { MenuIcon, ServerIcon } from "lucide-react"

/** Arriba de una conversación remota: su nombre y en qué servidor vive. */
export function RemoteHeader({
  title,
  serverName,
  running,
  onOpenSidebar
}: {
  title: string
  serverName: string
  running?: boolean
  onOpenSidebar: () => void
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-4">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-4" />
      </button>
      <h1 className="min-w-0 truncate text-sm font-medium">{title}</h1>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
        <ServerIcon className="size-3" />
        {serverName}
      </span>
      {running && (
        <span className="text-xs text-warning">
          Sigue respondiendo allá: recarga en un momento.
        </span>
      )}
    </header>
  )
}
