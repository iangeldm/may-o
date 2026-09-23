import { ShuffleIcon } from "lucide-react"
import { BrandLogo, hasBrandLogo } from "@/components/brand-logo"
import { DEFAULT_MODEL } from "../../libs/models"

/** La firma de un modelo: el logo de quien lo hizo o su inicial. */
export function ModelMark({
  modelId,
  provider,
  className = "size-5 text-[0.625rem]"
}: {
  modelId: string
  provider: string
  className?: string
}) {
  const isAuto = modelId === DEFAULT_MODEL.id

  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-md bg-muted leading-none font-bold tracking-tight text-foreground uppercase ${className}`}
    >
      {isAuto ? (
        <ShuffleIcon className="size-[1.2em]" />
      ) : hasBrandLogo(provider) ? (
        <BrandLogo
          name={provider}
          className="size-[65%]"
        />
      ) : (
        provider.charAt(0) || "?"
      )}
    </span>
  )
}
