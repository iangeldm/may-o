// El reconocimiento de voz del navegador (la web lo declara en
// components/ai-elements/speech-input.tsx). Aquí solo lo lee
// `features/voice/libs/recognition.ts`, copiado de la web; la app usa
// expo-speech-recognition.
interface Window {
  SpeechRecognition?: new () => unknown
  webkitSpeechRecognition?: new () => unknown
}
