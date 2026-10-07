import type { ReactNode } from "react"
import Link from "next/link"
import { KeyRoundIcon, MessagesSquareIcon, ShuffleIcon } from "lucide-react"
import { Orb } from "@/components/orb"
import { SITE } from "@/config/site"

// Lo que es May-O, en tres datos (solo lo que ya existe).
const FACTS = [
  {
    icon: ShuffleIcon,
    title: "Muchos modelos",
    text: "Los gratuitos de OpenRouter o los de tus claves."
  },
  {
    icon: MessagesSquareIcon,
    title: "Texto y voz",
    text: "Escríbele o háblale, en el mismo lugar."
  },
  {
    icon: KeyRoundIcon,
    title: "Tus claves, seguras",
    text: "Solo las usa el servidor; nunca vuelven al navegador."
  }
]

interface AuthShellProps {
  title: string
  subtitle: string
  /** La otra página de acceso ("¿No tienes cuenta?" → "Crear cuenta"). */
  other: { question: string; label: string; href: "/signin" | "/signup" }
  children: ReactNode
}

/**
 * Marco del acceso. En escritorio, a la izquierda, el panel de May-O (orbe,
 * promesa y tres datos); a la derecha, el formulario. En el teléfono, solo el
 * formulario con un orbe pequeño.
 */
export function AuthShell({
  title,
  subtitle,
  other,
  children
}: AuthShellProps) {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:p-3">
      <aside
        aria-label={`Qué es ${SITE.brand.name}`}
        className="relative hidden flex-col overflow-hidden rounded-[28px] bg-sidebar p-10 lg:flex"
      >
        <Link
          href={SITE.routes.home}
          className="w-fit font-heading text-xl font-semibold tracking-tight"
        >
          {SITE.brand.name}
        </Link>

        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <div aria-hidden>
            <Orb className="size-[min(30vw,380px)]" />
          </div>
          <p className="-mt-[min(3vw,36px)] max-w-lg font-heading text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance">
            Muchos modelos, una sola conversación.
          </p>
          <p className="mt-4 max-w-sm text-balance text-muted-foreground">
            Tu asistente de IA por texto y por voz, con modelos gratuitos o tus
            propias claves.
          </p>
        </div>

        <ul className="grid grid-cols-3 gap-6">
          {FACTS.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              className="flex flex-col gap-3"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-background">
                <Icon className="size-4" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-sm font-medium">{title}</span>
                <span className="text-xs leading-relaxed text-muted-foreground">
                  {text}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </aside>

      <div className="flex min-w-0 flex-col px-4 py-5 md:px-10 lg:py-7">
        <header className="window-drag window-inset-end window-inset-end-bare flex items-center justify-between gap-4 desktop:-mt-5 desktop:h-14 lg:desktop:-mt-10">
          <Link
            href={SITE.routes.home}
            className="font-heading text-xl font-semibold tracking-tight lg:invisible"
          >
            {SITE.brand.name}
          </Link>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <span className="hidden sm:inline">{other.question}</span>
            <Link
              href={other.href}
              className="rounded-full px-3 py-1.5 font-medium text-foreground transition-colors hover:bg-muted"
            >
              {other.label}
            </Link>
          </p>
        </header>

        <div className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col justify-center py-12">
          <div
            aria-hidden
            className="mb-8 lg:hidden"
          >
            <Orb size={64} />
          </div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance md:text-[2.75rem] md:leading-[1.05]">
            {title}
          </h1>
          <p className="mt-3 text-muted-foreground">{subtitle}</p>

          <div className="mt-10 flex flex-col gap-5">{children}</div>
        </div>
      </div>
    </main>
  )
}
