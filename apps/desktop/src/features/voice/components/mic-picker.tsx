"use client"

import type { ReactNode } from "react"
import {
  MicSelector,
  MicSelectorContent,
  MicSelectorEmpty,
  MicSelectorInput,
  MicSelectorItem,
  MicSelectorLabel,
  MicSelectorList,
  MicSelectorTrigger
} from "@/components/ai-elements/mic-selector"

interface MicPickerProps {
  value: string
  onChange: (deviceId: string) => void
  className: string
  children?: ReactNode
}

/** Selector de micrófono. `""` = el del sistema. */
export function MicPicker({
  value,
  onChange,
  className,
  children
}: MicPickerProps) {
  return (
    <MicSelector
      value={value || undefined}
      onValueChange={(deviceId) => onChange(deviceId ?? "")}
    >
      <MicSelectorTrigger
        aria-label="Elegir micrófono"
        title="Elegir micrófono"
        className={className}
      >
        {children}
      </MicSelectorTrigger>
      <MicSelectorContent
        popoverOptions={{
          side: "top",
          align: "end",
          sideOffset: 8,
          style: { width: 288 }
        }}
      >
        <MicSelectorInput />
        <MicSelectorList>
          {(devices) =>
            devices.map((device) => (
              <MicSelectorItem
                key={device.deviceId}
                value={device.deviceId}
                data-checked={device.deviceId === value}
              >
                <MicSelectorLabel
                  device={device}
                  className="truncate"
                />
              </MicSelectorItem>
            ))
          }
        </MicSelectorList>
        <MicSelectorEmpty />
      </MicSelectorContent>
    </MicSelector>
  )
}
