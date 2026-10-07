// Lo que `app/` y otras features pueden usar de voz.
export { VoiceCall } from "./sections/voice-call"
export { VoiceControls } from "./sections/voice-controls"
export { ReadAloudBar } from "./components/read-aloud-bar"
export { CallOptions } from "./components/call-options"
export { useReadAloud } from "./hooks/use-read-aloud"
export { useMicrophone } from "./hooks/use-microphone"
export { micConstraints, useVoiceSetting } from "./hooks/use-voice-setting"
export { MicLevel } from "./components/mic-level"
export {
  changeSpeechRate,
  createSpeaker,
  setSpeechRate,
  speechRate,
  stopSpeaking
} from "./libs/speaker"
export { toSpeechText } from "./libs/speech-text"
export type { Speaker } from "./libs/speaker"
export type { ReadAloud } from "./types"
