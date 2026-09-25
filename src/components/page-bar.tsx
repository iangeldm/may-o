import type { ReactNode } from "react"
import { MenuIcon } from "lucide-react"

/** Barra superior de las páginas de la app (proyectos, skills, conexiones): menú en móvil y ruta. */
export function PageBar({
  onOpenSidebar,
  children
}: {
  onOpenSidebar: () => void
  children: ReactNode
}) {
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
      <div className="flex min-w-0 flex-1 items-center gap-1 text-sm">
        {children}
      </div>
    </header>
  )
}
