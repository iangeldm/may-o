import { useEffect, useEffectEvent, useRef, useState } from "react"
import { SITE } from "@/config/site"
import { isUserTalking } from "../libs/recognition"
import {
  askMicrophone,
  canRecognize,
  listen,
  recognitionError
} from "../libs/recognizer"
import {
  type Speaker,
  createSpeaker,
  speak,
  stopSpeaking
} from "../libs/speaker"
import type { ReadAloud } from "../types"
import { useVoiceSetting } from "./use-voice-setting"

/*
 * Los hooks de voz de la web (use-read-aloud, use-answer-speaker,
 * use-listening) sobre expo-speech y expo-speech-recognition.
 */

/** El botón "Leer en voz alta": qué respuesta suena y cómo leer o callar. */
export function useReadAloud(): ReadAloud {
  const [voiceId] = useVoiceSetting("voice")
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [error, setError] = useState("")

  function stop() {
    stopSpeaking()
    setSpeakingId(null)
  }

  function toggle(id: string, text: string) {
    if (speakingId === id) return stop()
    setSpeakingId(id)
    setError("")
    speak(text, voiceId, (speechError) => {
      setSpeakingId((current) => (current === id ? null : current))
      if (speechError) setError(speechError)
    })
  }

  return { speakingId, error, toggle, stop }
}

/** No lee la respuesta que ya estaba al abrir la llamada ni una interrumpida. */
export function useAnswerSpeaker(
  answer: { id: string; text: string } | undefined,
  busy: boolean
) {
  const [voiceId] = useVoiceSetting("voice")
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState("")
  const speakerRef = useRef<{ id: string; speaker: Speaker } | null>(null)
  const skipIdRef = useRef(answer?.id)

  useEffect(() => {
    if (!answer || answer.id === skipIdRef.current) return
    if (speakerRef.current?.id !== answer.id) {
      speakerRef.current?.speaker.stop()
      const speaker = createSpeaker(voiceId, {
        onStart: () => setSpeaking(true),
        onEnd: (reason) => {
          setSpeaking(false)
          if (reason) setError(reason)
        }
      })
      speakerRef.current = { id: answer.id, speaker }
    }
    const { speaker } = speakerRef.current
    if (busy) {
      speaker.add(answer.text)
    } else {
      speaker.finish(answer.text)
      skipIdRef.current = answer.id
    }
  }, [answer, busy, voiceId])

  useEffect(() => () => speakerRef.current?.speaker.stop(), [])

  function stop() {
    speakerRef.current?.speaker.stop()
    speakerRef.current = null
    skipIdRef.current = answer?.id
    setSpeaking(false)
  }

  return { speaking, error, clearError: () => setError(""), stop }
}

/** Dictado: escucha una frase y la entrega al soltar o al callar. */
export function useDictation(onTranscript: (text: string) => void) {
  const [language] = useVoiceSetting("language")
  const [listening, setListening] = useState(false)
  const [error, setError] = useState("")
  const stopRef = useRef<(() => void) | null>(null)

  async function toggle() {
    if (stopRef.current) {
      stopRef.current()
      stopRef.current = null
      return setListening(false)
    }
    setError("")
    if (!canRecognize()) return setError(recognitionError("not-available"))
    if (!(await askMicrophone()))
      return setError(recognitionError("not-allowed"))

    setListening(true)
    stopRef.current = listen(
      language,
      { continuous: false },
      {
        onResult: (text, isFinal) => {
          if (isFinal && text.trim()) onTranscript(text.trim())
        },
        onError: (code) => {
          if (code !== "no-speech" && code !== "aborted") {
            setError(recognitionError(code))
          }
        },
        onEnd: () => {
          stopRef.current = null
          setListening(false)
        }
      }
    )
  }

  useEffect(() => () => stopRef.current?.(), [])

  return { listening, error, toggle }
}

// Silencio que da la frase por terminada en la llamada.
const PAUSE_MS = SITE.voice.pauseMs

/** La escucha de la llamada: descarta el eco de la IA y, si eres tú, la interrumpe. */
export function useListening({
  language,
  enabled,
  aiBusy,
  answerText,
  onPhrase,
  onInterrupt
}: {
  language: string
  enabled: boolean
  aiBusy: boolean
  answerText: string
  onPhrase: (text: string) => void
  onInterrupt: () => void
}) {
  const [heard, setHeard] = useState("")
  const [error, setError] = useState("")
  const [ready, setReady] = useState(false)
  const [round, setRound] = useState(0)

  const phrase = useEffectEvent(onPhrase)
  const interrupt = useEffectEvent(onInterrupt)
  const isEcho = useEffectEvent(
    (text: string) => aiBusy && !isUserTalking(text, answerText)
  )
  const aiIsBusy = useEffectEvent(() => aiBusy)
  const report = useEffectEvent((code: string) => {
    setError(recognitionError(code))
    setReady(false)
  })
  const markReady = useEffectEvent((value: boolean) => setReady(value))

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let stop: (() => void) | null = null
    let text = ""
    let interrupted = false
    let timer: ReturnType<typeof setTimeout> | undefined

    function finishPhrase() {
      clearTimeout(timer)
      const done = text.trim()
      text = ""
      interrupted = false
      setHeard("")
      if (done) phrase(done)
    }

    async function start() {
      if (!canRecognize()) return report("not-available")
      if (!(await askMicrophone())) return report("not-allowed")
      if (cancelled) return
      markReady(true)
      stop = listen(
        language,
        { continuous: true },
        {
          onResult: (current) => {
            if (!interrupted && aiIsBusy()) {
              if (isEcho(current)) return
              interrupted = true
              interrupt()
            }
            text = current
            setHeard(current)
            clearTimeout(timer)
            timer = setTimeout(finishPhrase, PAUSE_MS)
          },
          onError: (code) => {
            if (code === "no-speech" || code === "aborted") return
            report(code)
            cancelled = true
          },
          // Si el sistema corta la escucha, se vuelve a abrir.
          onEnd: () => {
            if (cancelled) return
            finishPhrase()
            setRound((value) => value + 1)
          }
        }
      )
    }

    start()
    return () => {
      cancelled = true
      clearTimeout(timer)
      stop?.()
    }
  }, [enabled, language, round])

  return {
    heard,
    error,
    ready,
    retry: () => {
      setError("")
      setRound((value) => value + 1)
    }
  }
}
