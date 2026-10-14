"use client"

import { useEffect, useRef, useState } from "react"
import { MicIcon, SquareIcon } from "lucide-react"
import { micConstraints } from "../hooks/use-voice-setting"
import { MIC_ERRORS } from "../libs/recognition"

// Cuánto dura la prueba si no la detienes.
const TEST_MS = 15_000

/**
 * "Probar micrófono": abre el micrófono elegido (con los ajustes de limpieza)
 * y muestra cuánto te oye. Si la barra apenas se mueve al hablar, el
 * asistente tampoco te va a oír bien.
 */
export function MicLevel() {
  const [testing, setTesting] = useState(false)
  const [level, setLevel] = useState(0)
  const [peak, setPeak] = useState(0)
  const [error, setError] = useState("")
  const stopRef = useRef<(() => void) | null>(null)

  useEffect(() => () => stopRef.current?.(), [])

  async function start() {
    setError("")
    setPeak(0)
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: micConstraints()
      })
    } catch (reason) {
      const name = reason instanceof Error ? reason.name : ""
      setError(MIC_ERRORS[name] ?? "No pudimos abrir el micrófono.")
      return
    }
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    analyser.fftSize = 1024
    context.createMediaStreamSource(stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    let frame = 0
    const tick = () => {
      analyser.getFloatTimeDomainData(samples)
      const rms = Math.sqrt(
        samples.reduce((sum, value) => sum + value * value, 0) / samples.length
      )
      // La voz normal ronda 0,05–0,2 de RMS: se lleva a 0–1.
      const value = Math.min(1, rms * 6)
      setLevel(value)
      setPeak((current) => Math.max(current, value))
      frame = requestAnimationFrame(tick)
    }
    tick()
    const timer = setTimeout(() => stopRef.current?.(), TEST_MS)
    stopRef.current = () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      stream.getTracks().forEach((track) => track.stop())
      void context.close()
      stopRef.current = null
      setTesting(false)
      setLevel(0)
    }
    setTesting(true)
  }

  const verdict = !peak
    ? "Habla normal unos segundos."
    : peak < 0.15
      ? "Te oye muy bajo: acércate o sube el volumen del micrófono en Windows."
      : peak > 0.98
        ? "Satura: baja el volumen del micrófono en Windows."
        : "Te oye bien."

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (testing ? stopRef.current?.() : void start())}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-muted/60 px-3 text-sm font-medium transition-colors hover:bg-muted"
        >
          {testing ? (
            <SquareIcon className="size-3.5" />
          ) : (
            <MicIcon className="size-3.5" />
          )}
          {testing ? "Detener" : "Probar micrófono"}
        </button>
        <div
          role="meter"
          aria-label="Nivel del micrófono"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(level * 100)}
          className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-orb transition-[width] duration-75"
            style={{ width: `${Math.round(level * 100)}%` }}
          />
        </div>
      </div>
      {(testing || peak > 0) && (
        <p className="text-xs text-muted-foreground">{verdict}</p>
      )}
      {error && (
        <p
          role="alert"
          className="text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  )
}
