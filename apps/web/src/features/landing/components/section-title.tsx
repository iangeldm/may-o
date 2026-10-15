import type { ReactNode } from "react"
import { cn } from "@/libs/utils"

/** El título y la entrada de cada sección de la landing. */
export function SectionTitle({
  id,
  title,
  children,
  className
}: {
  id: string
  title: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("max-w-2xl", className)}>
      <h2
        id={id}
        className="font-heading text-4xl leading-[1.05] font-semibold tracking-[-0.02em] text-balance md:text-5xl"
      >
        {title}
      </h2>
      {children && (
        <p className="mt-5 max-w-xl text-muted-foreground md:text-lg">
          {children}
        </p>
      )}
    </div>
  )
}
