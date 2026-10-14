import type { ComponentProps } from "react"
import Link from "next/link"
import { ChevronRightIcon, MenuIcon } from "lucide-react"

interface PageBarProps {
  onOpenSidebar: () => void
  title: string
  /** La página de arriba ("Extensiones ›", "Proyectos ›"), si la hay. */
  parent?: { href: ComponentProps<typeof Link>["href"]; label: string }
}

/** Barra superior de las páginas de la app (proyectos, extensiones, batalla): menú en móvil y ruta. */
export function PageBar({ onOpenSidebar, title, parent }: PageBarProps) {
  return (
    <header className="window-drag window-inset-end sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 bg-background px-3 md:px-6">
      <button
        type="button"
        onClick={onOpenSidebar}
        aria-label="Abrir menú"
        className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
      >
        <MenuIcon className="size-5" />
      </button>
      <div className="flex min-w-0 flex-1 items-center gap-1 text-sm">
        {parent && (
          <>
            <Link
              href={parent.href}
              className="shrink-0 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {parent.label}
            </Link>
            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
          </>
        )}
        <p className={`truncate font-medium ${parent ? "px-1.5" : ""}`}>
          {title}
        </p>
      </div>
    </header>
  )
}
