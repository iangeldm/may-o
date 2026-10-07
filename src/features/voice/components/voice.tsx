import { useEffect, useState } from "react"
import { Pressable, ScrollView, StyleSheet, View } from "react-native"
import * as Speech from "expo-speech"
import {
  AudioLinesIcon,
  CheckIcon,
  ChevronDownIcon,
  GlobeIcon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  PlayIcon,
  RotateCcwIcon,
  SquareIcon
} from "lucide-react-native"
import { Orb } from "@/components/orb"
import { Dialog } from "@/components/ui/dialog"
import { Icon } from "@/components/ui/icon"
import { Menu } from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { SITE } from "@/config/site"
import { apiPost } from "@/libs/api"
import { RADIUS, TYPE, alpha, useTheme } from "@/theme"
import {
  useAnswerSpeaker,
  useDictation,
  useListening
} from "../hooks/use-voice"
import { useVoiceSetting } from "../hooks/use-voice-setting"
import { callStatus } from "../libs/call-status"
import { playAudio, speak, stopSpeaking } from "../libs/speaker"
import type { ReadAloud, VoiceOption } from "../types"

/*
 * La voz en pantalla (web: read-aloud-bar, voice-controls, voice-call,
 * call-options y voice-picker).
 */

/** Barra "Hablando… Detener" mientras se lee una respuesta (o el error). */
export function ReadAloudBar({ readAloud }: { readAloud: ReadAloud }) {
  const { colors } = useTheme()
  if (readAloud.error) {
    return (
      <Text
        accessibilityRole="alert"
        variant="small"
        tone="destructive"
        style={styles.center}
      >
        {readAloud.error}
      </Text>
    )
  }
  if (!readAloud.speakingId) return null

  return (
    <View style={[styles.readBar, { backgroundColor: colors.sidebar }]}>
      <Orb
        state="speaking"
        size={24}
      />
      <Text
        variant="small"
        tone="muted"
      >
        Hablando…
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={readAloud.stop}
        style={[styles.readStop, { backgroundColor: colors.background }]}
      >
        <Text variant="caption">Detener</Text>
      </Pressable>
    </View>
  )
}

/** Dictado y, si hay `onStartCall`, el botón de la llamada. */
export function VoiceControls({
  onTranscript,
  onListeningChange,
  onStartCall,
  onError
}: {
  onTranscript: (text: string) => void
  onListeningChange: (listening: boolean) => void
  onStartCall?: () => void
  onError: (message: string) => void
}) {
  const { colors } = useTheme()
  const dictation = useDictation(onTranscript)

  useEffect(() => {
    onListeningChange(dictation.listening)
  }, [dictation.listening, onListeningChange])
  useEffect(() => {
    if (dictation.error) onError(dictation.error)
  }, [dictation.error, onError])

  return (
    <View
      accessibilityLabel="Voz"
      style={[styles.controls, { backgroundColor: alpha(colors.muted, 0.7) }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dictation.listening ? "Dejar de dictar" : "Dictar"}
        onPress={dictation.toggle}
        style={[
          styles.control,
          dictation.listening && { backgroundColor: colors.foreground }
        ]}
      >
        <Icon
          icon={MicIcon}
          color={dictation.listening ? "background" : "mutedForeground"}
        />
      </Pressable>
      {onStartCall && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hablar con la IA"
          onPress={onStartCall}
          style={styles.control}
        >
          <Icon
            icon={AudioLinesIcon}
            color="mutedForeground"
          />
        </Pressable>
      )}
    </View>
  )
}

/** La llamada: un panel en lugar del cuadro de texto. */
export function VoiceCall({
  busy,
  answer,
  error,
  onSend,
  onStop,
  onEnd
}: {
  busy: boolean
  answer?: { id: string; text: string }
  error?: string
  onSend: (text: string) => void
  onStop: () => void
  onEnd: () => void
}) {
  const { colors } = useTheme()
  const [language] = useVoiceSetting("language")
  const [muted, setMuted] = useState(false)
  const voice = useAnswerSpeaker(answer, busy)
  const aiBusy = busy || voice.speaking

  function interrupt() {
    voice.stop()
    if (busy) onStop()
  }

  const listening = useListening({
    language,
    enabled: !muted,
    aiBusy,
    answerText: answer?.text ?? "",
    onPhrase: (text) => {
      voice.clearError()
      onSend(text)
    },
    onInterrupt: interrupt
  })

  const status = callStatus({
    supported: true,
    micError: listening.error,
    heard: listening.heard,
    busy,
    speaking: voice.speaking,
    muted,
    ready: listening.ready
  })
  const aiError =
    !listening.heard && !aiBusy && !listening.error ? voice.error || error : ""
  const tone =
    status.tone === "error"
      ? "destructive"
      : status.tone === "heard"
        ? "default"
        : "muted"

  return (
    <View
      accessibilityLabel="Llamada con la IA"
      style={[styles.call, { backgroundColor: colors.sidebar }]}
    >
      <View style={styles.callHead}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={aiBusy ? "Interrumpir a la IA" : undefined}
          disabled={!aiBusy}
          onPress={interrupt}
        >
          <Orb
            state={status.orb}
            size={64}
          />
        </Pressable>
        <View
          accessibilityLiveRegion="polite"
          style={styles.flex}
        >
          <Text style={TYPE.dialogTitle}>{status.label}</Text>
          {status.caption ? (
            <Text
              variant="small"
              tone={tone}
              numberOfLines={2}
            >
              {status.caption}
            </Text>
          ) : null}
          {aiError ? (
            <Text
              variant="small"
              tone="destructive"
              numberOfLines={2}
            >
              {aiError}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.callFoot}>
        <CallOptions />
        <View style={styles.callButtons}>
          {listening.error ? (
            <Pressable
              accessibilityRole="button"
              onPress={listening.retry}
              style={[styles.pill, { backgroundColor: colors.background }]}
            >
              <Icon icon={RotateCcwIcon} />
              <Text variant="label">Reintentar</Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                muted ? "Activar micrófono" : "Silenciar micrófono"
              }
              accessibilityState={{ selected: muted }}
              onPress={() => setMuted(!muted)}
              style={[
                styles.round,
                {
                  backgroundColor: muted ? colors.foreground : colors.background
                }
              ]}
            >
              <Icon
                icon={muted ? MicOffIcon : MicIcon}
                color={muted ? "background" : "foreground"}
              />
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Detener respuesta"
            disabled={!aiBusy}
            onPress={interrupt}
            style={[
              styles.round,
              { backgroundColor: colors.background, opacity: aiBusy ? 1 : 0.4 }
            ]}
          >
            <Icon
              icon={SquareIcon}
              size={14}
            />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              voice.stop()
              onEnd()
            }}
            style={[styles.pill, { backgroundColor: colors.destructive }]}
          >
            <Icon
              icon={PhoneOffIcon}
              color="#ffffff"
            />
            <Text
              variant="label"
              style={styles.white}
            >
              Terminar
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  )
}

// Idiomas en los que se puede hablar (los mismos de la web).
const LANGUAGES = [
  { id: "es-CO", name: "Español (Colombia)", short: "Español · CO" },
  { id: "es-MX", name: "Español (México)", short: "Español · MX" },
  { id: "es-AR", name: "Español (Argentina)", short: "Español · AR" },
  { id: "es-ES", name: "Español (España)", short: "Español · ES" },
  { id: "es-US", name: "Español (Estados Unidos)", short: "Español · US" },
  { id: "en-US", name: "English (US)", short: "English · US" },
  { id: "pt-BR", name: "Português (Brasil)", short: "Português · BR" }
]

/** Idioma y voz de la llamada (compartidos con el dictado y la lectura). */
export function CallOptions() {
  const { colors } = useTheme()
  const [language, setLanguage] = useVoiceSetting("language")
  const current = LANGUAGES.find((item) => item.id === language)

  return (
    <View style={styles.options}>
      <Menu
        side="top"
        width={240}
        entries={[
          { heading: "Idioma en el que hablas" },
          ...LANGUAGES.map((item) => ({
            label: item.name,
            icon: item.id === language ? CheckIcon : undefined,
            onSelect: () => setLanguage(item.id)
          }))
        ]}
        trigger={({ onPress }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Idioma en el que hablas: ${current?.name ?? language}. Cambiar`}
            onPress={onPress}
            style={[styles.chip, { backgroundColor: colors.background }]}
          >
            <Icon
              icon={GlobeIcon}
              size={14}
              color="mutedForeground"
            />
            <Text
              variant="label"
              numberOfLines={1}
            >
              {current?.short ?? language}
            </Text>
            <Icon
              icon={ChevronDownIcon}
              size={14}
              color="mutedForeground"
            />
          </Pressable>
        )}
      />
      <VoicePicker />
    </View>
  )
}

const SAMPLE = `Hola, soy ${SITE.brand.name}. Así sonarán mis respuestas.`

/** La voz de la IA: las de la nube (con tu clave) y las del sistema. */
function VoicePicker() {
  const { colors } = useTheme()
  const [voiceId, setVoiceId] = useVoiceSetting("voice")
  const [open, setOpen] = useState(false)
  const [voices, setVoices] = useState<VoiceOption[]>([])
  const [previewing, setPreviewing] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiPost<VoiceOption[]>("/api/app/getCloudVoices", { args: [] }).catch(
        () => []
      ),
      Speech.getAvailableVoicesAsync().catch(() => [])
    ]).then(([cloud, system]) => {
      if (cancelled) return
      const local: VoiceOption[] = system
        .filter((voice) => voice.language.toLowerCase().startsWith("es"))
        .map((voice) => ({
          id: `browser:${voice.identifier}`,
          name: voice.name,
          provider: "browser",
          description: `${voice.language} · del sistema`
        }))
      setVoices([...(cloud ?? []), ...local])
    })
    return () => {
      cancelled = true
    }
  }, [])

  const current = voices.find((voice) => voice.id === voiceId)

  function preview(voice: VoiceOption) {
    if (previewing === voice.id) {
      stopSpeaking()
      return setPreviewing(null)
    }
    setPreviewing(voice.id)
    const done = () =>
      setPreviewing((item) => (item === voice.id ? null : item))
    if (voice.previewUrl) playAudio(voice.previewUrl, done)
    else speak(SAMPLE, voice.id, done)
  }

  function close() {
    stopSpeaking()
    setPreviewing(null)
    setOpen(false)
  }

  const groups = [
    { title: "OpenAI", items: voices.filter((v) => v.provider === "openai") },
    {
      title: "ElevenLabs",
      items: voices.filter((v) => v.provider === "elevenlabs")
    },
    {
      title: "Del sistema · Español",
      items: voices.filter((v) => v.provider === "browser")
    }
  ]

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Voz de la IA: ${current?.name ?? "predeterminada"}. Cambiar voz`}
        onPress={() => setOpen(true)}
        style={[styles.chip, { backgroundColor: colors.background }]}
      >
        <Text
          variant="label"
          numberOfLines={1}
        >
          {current?.name ?? "Voz del sistema"}
        </Text>
        <Icon
          icon={ChevronDownIcon}
          size={14}
          color="mutedForeground"
        />
      </Pressable>

      <Dialog
        open={open}
        onClose={close}
        title="Elegir la voz de la IA"
        description={
          voices.some((voice) => voice.provider !== "browser")
            ? "Las voces de OpenAI y ElevenLabs usan tu clave y gastan saldo de tu cuenta."
            : "Para voces más realistas, conecta OpenAI o ElevenLabs en Configuración → Proveedores."
        }
      >
        <ScrollView style={styles.voiceList}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setVoiceId("")
              close()
            }}
            style={[
              styles.voice,
              !voiceId && { backgroundColor: colors.muted }
            ]}
          >
            <Text
              variant="label"
              style={styles.flex}
            >
              Voz del sistema
            </Text>
            {!voiceId && <Icon icon={CheckIcon} />}
          </Pressable>
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <View key={group.title}>
                <Text
                  variant="caption"
                  tone="muted"
                  style={styles.groupTitle}
                >
                  {group.title}
                </Text>
                {group.items.map((voice) => (
                  <Pressable
                    key={voice.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setVoiceId(voice.id)
                      close()
                    }}
                    style={[
                      styles.voice,
                      voice.id === voiceId && { backgroundColor: colors.muted }
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Escuchar ${voice.name}`}
                      onPress={() => preview(voice)}
                      style={[
                        styles.preview,
                        { backgroundColor: colors.muted }
                      ]}
                    >
                      <Icon
                        icon={previewing === voice.id ? SquareIcon : PlayIcon}
                        size={14}
                      />
                    </Pressable>
                    <View style={styles.flex}>
                      <Text
                        variant="label"
                        numberOfLines={1}
                      >
                        {voice.name}
                      </Text>
                      {voice.description ? (
                        <Text
                          variant="xs"
                          tone="muted"
                          numberOfLines={1}
                        >
                          {voice.description}
                        </Text>
                      ) : null}
                    </View>
                    {voice.id === voiceId && <Icon icon={CheckIcon} />}
                  </Pressable>
                ))}
              </View>
            )
          )}
        </ScrollView>
      </Dialog>
    </>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: "center", marginBottom: 8 },
  white: { color: "#ffffff" },
  readBar: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
    borderRadius: RADIUS.full,
    paddingVertical: 4,
    paddingLeft: 8,
    paddingRight: 4
  },
  readStop: {
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 4
  },
  controls: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    borderRadius: RADIUS.lg,
    padding: 2
  },
  control: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center"
  },
  call: { gap: 12, borderRadius: 24, padding: 12 },
  callHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  callFoot: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  callButtons: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center"
  },
  pill: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: RADIUS.full,
    paddingHorizontal: 16
  },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 6, flexShrink: 1 },
  chip: {
    height: 32,
    maxWidth: 176,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12
  },
  voiceList: { maxHeight: 420 },
  groupTitle: { paddingHorizontal: 8, paddingTop: 10, paddingBottom: 4 },
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: RADIUS.lg,
    paddingHorizontal: 8,
    paddingVertical: 8
  },
  preview: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center"
  }
})
