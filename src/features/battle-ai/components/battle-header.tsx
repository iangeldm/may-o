import { MenuIcon } from "lucide-react"

/** Barra superior, como la del chat: el título y el menú en móvil. */
export function BattleHeader({ onOpenSidebar }: { onOpenSidebar: () => void }) {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 bg-background px-3 md:px-6">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium">
        Batalla de modelos
      </p>
    </header>
  )
}
