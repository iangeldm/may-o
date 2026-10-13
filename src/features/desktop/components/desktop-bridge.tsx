"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { SITE } from "@/config/site"
import { getDesktop } from "../libs/desktop"
import { WhatsNewDialog } from "./whats-new-dialog"

/**
 * Une la página con la ventana: le pasa el tema (para Mica y los botones de la
 * ventana), abre lo que llega del invocador rápido y de la bandeja, y muestra
 * las novedades tras actualizar. En un navegador no hace nada.
 */
export function DesktopBridge() {
  const { theme } = useTheme()
  const router = useRouter()

  useEffect(() => {
    getDesktop()?.setTheme(theme ?? "system")
  }, [theme])

  useEffect(() => {
    const desktop = getDesktop()
    if (!desktop) return
    // `n` cambia cada vez: la misma pregunta dos veces abre dos conversaciones.
    const stopAsk = desktop.onAsk((text) =>
      router.push(
        `${SITE.routes.chat}?q=${encodeURIComponent(text)}&n=${Date.now()}`
      )
    )
    const stopNewChat = desktop.onNewChat(() =>
      router.push(`${SITE.routes.chat}?n=${Date.now()}`)
    )
    return () => {
      stopAsk()
      stopNewChat()
    }
  }, [router])

  return <WhatsNewDialog />
}
