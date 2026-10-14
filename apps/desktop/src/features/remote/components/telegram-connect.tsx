"use client"

import { useEffect, useState } from "react"
import { StatusPill } from "@/components/status-pill"
import { getRemoteTelegram } from "../actions/get-remote-telegram"
import { pairRemoteTelegram } from "../actions/pair-remote-telegram"
import { unlinkRemoteTelegram } from "../actions/unlink-remote-telegram"
import type { TelegramPairing, TelegramStatus } from "../types"
import { QrCode } from "./qr-code"

const BUTTON =
  "h-9 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-50"

/**
 * «Conectar Telegram»: pide un código al servidor (POST /v1/telegram/pair) y
 * muestra el QR del enlace t.me que abre el bot con el código puesto.
 */
export function TelegramConnect() {
  const [status, setStatus] = useState<TelegramStatus | null>()
  const [pairing, setPairing] = useState<TelegramPairing | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    void getRemoteTelegram().then((next) => active && setStatus(next))
    return () => {
      active = false
    }
  }, [])

  async function pair() {
    setBusy(true)
    setError("")
    const result = await pairRemoteTelegram()
    setBusy(false)
    if ("error" in result) return setError(result.error)
    setPairing(result.pairing)
  }

  async function unlink() {
    setBusy(true)
    const result = await unlinkRemoteTelegram()
    setBusy(false)
    if (result.error) return setError(result.error)
    setStatus(await getRemoteTelegram())
  }

  if (status === undefined) {
    return <p className="text-sm text-muted-foreground">Cargando…</p>
  }
  const linked = status?.linked ?? []

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-sidebar p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm">
          {status?.bot
            ? `Bot del servidor: ${status.bot}`
            : "Tu servidor aún no tiene bot (mayo gateway token)."}
        </span>
        <StatusPill tone={linked.length > 0 ? "success" : "neutral"}>
          {linked.length > 0
            ? `${linked.length} unido${linked.length === 1 ? "" : "s"}`
            : "Sin unir"}
        </StatusPill>
      </div>

      {linked.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {linked.map((item) => (
            <li key={`${item.name}-${item.linkedAt}`}>
              {item.name}
              {item.home ? " · recibe los avisos" : ""}
            </li>
          ))}
        </ul>
      )}

      {pairing && (
        <div className="flex flex-col items-center gap-2 rounded-lg bg-background p-4 text-center">
          {pairing.link ? (
            <>
              <QrCode
                value={pairing.link}
                label="QR para abrir el bot de Telegram con tu código"
              />
              <a
                href={pairing.link}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium underline underline-offset-4"
              >
                {pairing.link}
              </a>
            </>
          ) : (
            <p className="text-sm">
              Tu servidor aún no conoce su bot: escríbele{" "}
              <code>/start {pairing.code}</code> cuando esté listo.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Código <strong className="font-mono">{pairing.code}</strong> · vence{" "}
            {new Date(pairing.expiresAt).toLocaleTimeString("es-CO", {
              hour: "2-digit",
              minute: "2-digit"
            })}
          </p>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        {linked.length > 0 ? (
          <button
            type="button"
            onClick={() => void unlink()}
            disabled={busy}
            className={`${BUTTON} text-destructive hover:bg-destructive/10`}
          >
            Desunir Telegram
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void pair()}
          disabled={busy}
          className={`${BUTTON} bg-foreground text-background hover:opacity-90`}
        >
          {pairing ? "Otro código" : "Conectar Telegram"}
        </button>
      </div>
    </div>
  )
}
