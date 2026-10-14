import { BrandLogo } from "@/components/brand-logo"
import { SITE } from "@/config/site"
import { PROVIDERS } from "@/libs/ai/providers"
import type { ShowcaseProvider } from "../../types"
import { ModelShowcase } from "./model-showcase"

// Proveedores de la nube (sin OpenRouter, que es el "Automático").
const CLOUD: ShowcaseProvider[] = PROVIDERS.filter(
  (provider) => provider.kind === "cloud"
).map(({ id, name, description }) => ({ id, name, description }))

const LOCAL = [
  { id: "ollama", name: "Ollama" },
  { id: "lmstudio", name: "LM Studio" },
  { id: "vllm", name: "vLLM" }
]

export function ModelsSection() {
  return (
    <section
      id="modelos"
      aria-labelledby="models-title"
      className="mx-auto grid max-w-6xl scroll-mt-24 gap-12 px-4 py-24 *:min-w-0 md:px-6 md:py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center"
    >
      <div>
        <h2
          id="models-title"
          className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
        >
          Todos los modelos, en un solo lugar.
        </h2>
        <p className="mt-5 max-w-md text-muted-foreground md:text-lg">
          Empieza gratis: OpenRouter elige por ti un modelo gratuito. Cuando
          quieras, conecta tu propia clave de OpenAI, Anthropic, Google, Groq,
          DeepSeek, Mistral o xAI, pagas solo lo que uses y cambias de modelo en
          medio de la conversación.
        </p>

        <dl className="mt-10 flex flex-col gap-6 text-sm">
          <div>
            <dt className="font-medium">Voces</dt>
            <dd className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
              <span>Las de tu navegador, gratis</span>
              <span className="flex items-center gap-1.5">
                <BrandLogo
                  name="openai"
                  className="size-4 text-foreground"
                />
                OpenAI
              </span>
              <span className="flex items-center gap-1.5">
                <BrandLogo
                  name="elevenlabs"
                  className="size-4 text-foreground"
                />
                ElevenLabs
              </span>
            </dd>
          </div>
          <div>
            <dt className="font-medium">En tu navegador</dt>
            <dd className="mt-2 text-muted-foreground">
              Qwen, Llama, Gemma o Phi: se descargan una vez y responden en tu
              equipo, sin clave y sin costo (Chrome o Edge en un computador).
            </dd>
          </div>
          <div>
            <dt className="font-medium">En tu propio equipo</dt>
            <dd className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
              {LOCAL.map((local) => (
                <span
                  key={local.id}
                  className="flex items-center gap-1.5"
                >
                  <BrandLogo
                    name={local.id}
                    className="size-4 text-foreground"
                  />
                  {local.name}
                </span>
              ))}
              <span className="basis-full">
                Si instalas {SITE.brand.name} en tu computador.
              </span>
            </dd>
          </div>
        </dl>
      </div>

      <ModelShowcase providers={CLOUD} />
    </section>
  )
}
