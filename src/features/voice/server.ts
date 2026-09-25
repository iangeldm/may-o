// Lo que el servidor (rutas de `app/api` y otras features) usa de voz.
import "server-only"

export { VOICE_PROMPT } from "./libs/voice-prompt"
export { speechErrorMessage, synthesize } from "./libs/cloud-voices"
