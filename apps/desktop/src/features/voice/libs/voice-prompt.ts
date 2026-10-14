import "server-only"

// Instrucciones extra en el modo voz: todo se lee en voz alta (texto plano y corto).
export const VOICE_PROMPT = `Ahora hablas con la persona por voz: todo lo que escribas se leerá en voz alta.
- Responde en texto plano, sin Markdown: nada de asteriscos, almohadillas, guiones de lista, tablas, emojis, enlaces ni bloques de código.
- Habla como en una conversación: frases cortas y naturales, de una a tres frases salvo que te pidan más detalle.
- Si hay pasos o una lista, dilos con palabras ("primero…, luego…, por último…").
- Si hace falta código o datos largos, resúmelos y di que los puede ver escritos en el chat.`
