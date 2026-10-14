import { EyeOffIcon, KeyRoundIcon } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { StatusPill } from "@/components/status-pill"
import { SITE } from "@/config/site"
import { findProvider } from "@/libs/ai/providers"

const PROMISES = [
  {
    title: "Tus claves no vuelven a tu navegador",
    text: "Se guardan en tu cuenta y solo el servidor las usa para hablar con cada proveedor. Tú ves los últimos cuatro caracteres."
  },
  {
    title: "Tus conversaciones son solo tuyas",
    text: "Cada chat y cada archivo queda en tu cuenta, visible solo para ti, salvo que compartas una conversación por enlace."
  },
  {
    title: "Tú decides qué se borra",
    text: "Exporta tus conversaciones, revisa los archivos que enviaste, corrige tu memoria y borra lo que quieras."
  }
]

/** "Tus claves son tuyas": cómo se cuidan claves y datos. */
export function KeysSection() {
  return (
    <section
      aria-labelledby="keys-title"
      className="mx-auto grid max-w-6xl gap-12 px-4 pt-24 pb-8 *:min-w-0 md:px-6 md:pt-32 md:pb-8 lg:grid-cols-2 lg:items-center"
    >
      <figure className="order-last flex flex-col gap-2 rounded-[28px] bg-sidebar p-3 lg:order-first">
        <div className="flex items-center gap-3 rounded-[20px] bg-background p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-muted">
            <BrandLogo
              name="anthropic"
              className="size-5"
            />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-medium">Anthropic</span>
            <span className="block text-xs text-muted-foreground">
              {findProvider("anthropic")?.description}
            </span>
          </span>
          <StatusPill tone="success">Conectado · …7f3a</StatusPill>
        </div>
        <div className="flex items-center gap-3 rounded-[20px] bg-background p-4">
          <KeyRoundIcon className="size-4 text-muted-foreground" />
          <span className="flex-1 font-mono text-sm tracking-widest text-muted-foreground">
            ••••••••••••••••7f3a
          </span>
          <EyeOffIcon className="size-4 text-muted-foreground" />
        </div>
        <div className="flex items-center gap-3 rounded-[20px] bg-background p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-muted">
            <BrandLogo
              name="google"
              className="size-5"
            />
          </span>
          <span className="flex-1">
            <span className="block text-sm font-medium">Google</span>
            <span className="block text-xs text-muted-foreground">
              {findProvider("google")?.description}
            </span>
          </span>
          <StatusPill tone="neutral">Sin conectar</StatusPill>
        </div>
        <figcaption className="px-2 pt-1 text-xs text-muted-foreground">
          Ejemplo de Configuración → Proveedores.
        </figcaption>
      </figure>

      <div>
        <h2
          id="keys-title"
          className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
        >
          Las claves son tuyas.
        </h2>
        <p className="mt-5 max-w-md text-muted-foreground md:text-lg">
          <span className="whitespace-nowrap">{SITE.brand.name}</span> no trae
          una clave compartida: cada persona conecta las suyas y paga directo a
          cada proveedor, solo si quiere.
        </p>
        <ul className="mt-10 flex flex-col gap-6">
          {PROMISES.map((promise) => (
            <li key={promise.title}>
              <h3 className="font-medium">{promise.title}</h3>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {promise.text}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
