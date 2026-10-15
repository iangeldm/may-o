/*
 * Logos de las empresas de IA (/public/logos, de @lobehub/icons-static-svg).
 * Los "-color.svg" van con sus colores; los de un color toman el del texto.
 */

// Nombre normalizado → archivo del logo.
const LOGOS: Record<string, string> = {
  openrouter: "openrouter",
  openai: "openai",
  anthropic: "anthropic",
  claude: "claude-color",
  google: "gemini-color",
  gemini: "gemini-color",
  groq: "groq",
  elevenlabs: "elevenlabs",
  deepseek: "deepseek-color",
  mistral: "mistral-color",
  mistralai: "mistral-color",
  xai: "xai",
  ollama: "ollama",
  lmstudio: "lmstudio",
  vllm: "vllm-color",
  meta: "meta-color",
  metallama: "meta-color",
  qwen: "qwen-color",
  nvidia: "nvidia-color",
  cohere: "cohere-color",
  microsoft: "microsoft-color",
  perplexity: "perplexity-color",
  moonshot: "moonshot",
  moonshotai: "moonshot",
  zai: "zhipu-color",
  zhipu: "zhipu-color",
  zhipuai: "zhipu-color",
  minimax: "minimax-color",
  baidu: "baidu-color",
  bytedance: "bytedance-color",
  bytedanceseed: "bytedance-color",
  alibaba: "alibaba-color",
  ibm: "ibm",
  ibmgranite: "ibm",
  liquid: "liquid",
  inception: "inception",
  nous: "nousresearch",
  nousresearch: "nousresearch",
  ai21: "ai21",
  tencent: "tencent-color",
  stepfun: "stepfun-color",
  stepfunai: "stepfun-color",
  // Canales de mensajería (de simple-icons, en un color).
  telegram: "telegram",
  whatsapp: "whatsapp",
  discord: "discord",
  slack: "slack",
  // La red social X (no confundir con xAI).
  x: "x"
}

/** "Meta Llama" → "metallama", "Z.ai" → "zai". */
function normalize(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "")
}

export function hasBrandLogo(name: string): boolean {
  return normalize(name) in LOGOS
}

/** El logo de una empresa o, si no lo tenemos, su inicial en gris. */
export function BrandLogo({
  name,
  className = "size-4"
}: {
  name: string
  className?: string
}) {
  const file = LOGOS[normalize(name)]

  if (!file) {
    return (
      <span
        aria-hidden
        className={`grid shrink-0 place-items-center rounded-[25%] bg-muted text-[0.6em] leading-none font-bold text-foreground uppercase ${className}`}
      >
        {name.charAt(0) || "?"}
      </span>
    )
  }

  const src = `/logos/${file}.svg`

  if (file.endsWith("-color")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- SVG pequeño y local
      <img
        src={src}
        alt=""
        aria-hidden
        className={`shrink-0 ${className}`}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={`shrink-0 bg-current ${className}`}
      style={{
        maskImage: `url(${src})`,
        maskSize: "contain",
        maskRepeat: "no-repeat",
        maskPosition: "center"
      }}
    />
  )
}
