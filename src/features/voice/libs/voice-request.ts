/** Lo que agrega el modo voz a cada mensaje: `voice` (respuesta hablada) y esfuerzo bajo (más rápido). */
export function voiceRequest(reasoning: boolean) {
  return { voice: true, effort: reasoning ? ("low" as const) : undefined }
}
