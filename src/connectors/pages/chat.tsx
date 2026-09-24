"use client"

import type { ComponentProps } from "react"
import { AppShell, type FrameData } from "@/connectors/app-shell"
import { CHAT_PLUGS } from "@/connectors/chat-plugs"
import { Chat } from "@/features/chat"

type ChatConnectorProps = { frame: FrameData } & Omit<
  ComponentProps<typeof Chat>,
  "profile" | "renderFrame" | "plugs"
>

/** /chat y /chat/<id>: el chat dentro del marco, con sus enchufes. */
export function ChatConnector({ frame, ...chat }: ChatConnectorProps) {
  return (
    <Chat
      {...chat}
      profile={frame.profile}
      plugs={CHAT_PLUGS}
      renderFrame={(props) => (
        <AppShell
          {...frame}
          {...props}
        />
      )}
    />
  )
}
