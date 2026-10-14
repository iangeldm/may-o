import type { ComponentProps } from "react"

/**
 * Un checkbox con `role="switch"`: funciona en formularios y dentro de un
 * `<label>`.
 */
export function Switch({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        {...props}
      />
      <span
        aria-hidden
        className="h-6 w-10 rounded-full bg-muted-foreground/30 transition-colors peer-checked:bg-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground peer-disabled:opacity-40 after:absolute after:top-1 after:left-1 after:size-4 after:rounded-full after:bg-background after:transition-transform peer-checked:after:translate-x-4"
      />
    </span>
  )
}
