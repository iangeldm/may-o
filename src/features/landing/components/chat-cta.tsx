import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { SITE } from "@/config/site"
import { cn } from "@/libs/utils"

/** La única acción de la landing: probar el chat (sin sesión, pasa por /signin). */
export function ChatCta({
  size = "lg",
  className
}: {
  size?: "sm" | "lg"
  className?: string
}) {
  return (
    <Link
      href={SITE.routes.chat}
      className={cn(
        "group inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-foreground font-medium text-background transition-[opacity,transform] duration-200 hover:opacity-85 active:scale-[0.98]",
        size === "lg" ? "h-12 px-6 text-base" : "h-9 px-4 text-sm",
        className
      )}
    >
      Probar el chat
      <ArrowRightIcon
        aria-hidden
        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
      />
    </Link>
  )
}
