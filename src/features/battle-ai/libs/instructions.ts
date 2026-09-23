/** Largo máximo de las instrucciones avanzadas. */
export const INSTRUCTIONS_MAX_LENGTH = 4000

/**
 * Lo que recibe cada modelo antes del reto (editable en "Instrucciones
 * avanzadas"). Iguales para todos: la batalla es justa.
 */
export const DEFAULT_INSTRUCTIONS = `Compites en un reto cara a cara: otros modelos reciben exactamente el mismo pedido y tu respuesta se compara con la de ellos en calidad, cuidado y exactitud.
Responde en el idioma de la persona, de forma clara y completa. Usa Markdown cuando ayude.`

/** Lo que se suma con "Página web": una sola página lista para la vista previa. */
export const WEB_INSTRUCTIONS = `Responde en dos partes, en este orden:
1. Una respuesta corta (2 a 4 frases) con tu enfoque y las decisiones importantes. Sin títulos.
2. La solución completa como UN documento HTML autocontenido dentro de un único bloque \`\`\`html. El documento debe:
- Empezar con <!doctype html> e incluir <html>, <head> y <body>.
- Tener el CSS en una etiqueta <style> del <head> (se permiten hojas de estilo de CDNs confiables).
- Tener el JavaScript en etiquetas <script>, sin paso de compilación. Puede cargar librerías de CDNs reconocidos (jsDelivr, unpkg, esm.sh, cdnjs).
- Usar SVG en línea para los iconos sencillos.
- Ser cuidado, responsive, accesible y funcionar al abrirlo.
No escribas nada después del bloque.`

/** Las instrucciones finales: las de la persona (o las de siempre) + las de página web. */
export function buildInstructions(custom: string, webMode: boolean): string {
  const base = custom.trim() || DEFAULT_INSTRUCTIONS
  return webMode ? `${base}\n\n${WEB_INSTRUCTIONS}` : base
}
