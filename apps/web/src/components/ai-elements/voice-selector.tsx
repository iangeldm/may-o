"use client"

import type { ComponentProps, ReactNode } from "react"
import { useCallback } from "react"
import { useControllableState } from "@radix-ui/react-use-controllable-state"
import { PauseIcon, PlayIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger
} from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/libs/utils"

export type VoiceSelectorProps = ComponentProps<typeof Dialog>

export const VoiceSelector = ({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: VoiceSelectorProps) => {
  const [open, setOpen] = useControllableState({
    defaultProp: defaultOpen,
    onChange: onOpenChange,
    prop: openProp
  })

  return (
    <Dialog
      onOpenChange={setOpen}
      open={open}
      {...props}
    >
      {children}
    </Dialog>
  )
}

export type VoiceSelectorTriggerProps = ComponentProps<typeof DialogTrigger>

export const VoiceSelectorTrigger = (props: VoiceSelectorTriggerProps) => (
  <DialogTrigger {...props} />
)

export type VoiceSelectorContentProps = ComponentProps<typeof DialogContent> & {
  title?: ReactNode
}

export const VoiceSelectorContent = ({
  className,
  children,
  title = "Voice Selector",
  ...props
}: VoiceSelectorContentProps) => (
  <DialogContent
    aria-describedby={undefined}
    className={cn("p-0", className)}
    {...props}
  >
    <DialogTitle className="sr-only">{title}</DialogTitle>
    <Command className="**:data-[slot=command-input-wrapper]:h-auto">
      {children}
    </Command>
  </DialogContent>
)

export type VoiceSelectorInputProps = ComponentProps<typeof CommandInput>

export const VoiceSelectorInput = ({
  className,
  ...props
}: VoiceSelectorInputProps) => (
  <CommandInput
    className={cn("h-auto py-3.5", className)}
    {...props}
  />
)

export type VoiceSelectorListProps = ComponentProps<typeof CommandList>

export const VoiceSelectorList = (props: VoiceSelectorListProps) => (
  <CommandList {...props} />
)

export type VoiceSelectorEmptyProps = ComponentProps<typeof CommandEmpty>

export const VoiceSelectorEmpty = (props: VoiceSelectorEmptyProps) => (
  <CommandEmpty {...props} />
)

export type VoiceSelectorGroupProps = ComponentProps<typeof CommandGroup>

export const VoiceSelectorGroup = (props: VoiceSelectorGroupProps) => (
  <CommandGroup {...props} />
)

export type VoiceSelectorItemProps = ComponentProps<typeof CommandItem>

export const VoiceSelectorItem = ({
  className,
  ...props
}: VoiceSelectorItemProps) => (
  <CommandItem
    className={cn("px-4 py-2", className)}
    {...props}
  />
)

export type VoiceSelectorNameProps = ComponentProps<"span">

export const VoiceSelectorName = ({
  className,
  ...props
}: VoiceSelectorNameProps) => (
  <span
    className={cn("flex-1 truncate text-left font-medium", className)}
    {...props}
  />
)

export type VoiceSelectorDescriptionProps = ComponentProps<"span">

export const VoiceSelectorDescription = ({
  className,
  ...props
}: VoiceSelectorDescriptionProps) => (
  <span
    className={cn("text-xs text-muted-foreground", className)}
    {...props}
  />
)

export type VoiceSelectorPreviewProps = Omit<
  ComponentProps<"button">,
  "children"
> & {
  playing?: boolean
  loading?: boolean
  onPlay?: () => void
}

export const VoiceSelectorPreview = ({
  className,
  playing,
  loading,
  onPlay,
  onClick,
  ...props
}: VoiceSelectorPreviewProps) => {
  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation()
      onClick?.(event)
      onPlay?.()
    },
    [onClick, onPlay]
  )

  let icon = <PlayIcon className="size-3" />

  if (loading) {
    icon = <Spinner className="size-3" />
  } else if (playing) {
    icon = <PauseIcon className="size-3" />
  }

  return (
    <Button
      aria-label={playing ? "Pause preview" : "Play preview"}
      className={cn("size-6", className)}
      disabled={loading}
      onClick={handleClick}
      size="icon-sm"
      type="button"
      variant="outline"
      {...props}
    >
      {icon}
    </Button>
  )
}
