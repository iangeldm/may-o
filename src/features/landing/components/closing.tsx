import Link from "next/link"
import { SITE } from "@/config/site"
import { ChatCta } from "./chat-cta"
import { ClosingOrb } from "./closing-orb"

export function Closing() {
  return (
    <section
      aria-labelledby="closing-title"
      className="overflow-hidden bg-sidebar"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center px-4 pt-20 pb-24 text-center md:px-6 md:pt-28 md:pb-32">
        <ClosingOrb />
        <h2
          id="closing-title"
          className="-mt-6 max-w-2xl font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-6xl"
        >
          Pruébalo hoy. Empezar es gratis.
        </h2>
        <p className="mt-5 max-w-md text-balance text-muted-foreground md:text-lg">
          Crea tu cuenta, conecta OpenRouter y conversa. Por escrito o en voz
          alta.
        </p>
        <div className="mt-9 flex flex-col items-center gap-3 sm:flex-row">
          <ChatCta />
          <Link
            href={SITE.routes.signUp}
            className="inline-flex h-12 items-center rounded-full px-6 text-base font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            Crear cuenta
          </Link>
        </div>
      </div>
    </section>
  )
}
