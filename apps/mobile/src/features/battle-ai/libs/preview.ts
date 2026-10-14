// Copiado de may-o/src/features/battle-ai/libs/preview.ts (scripts/sync-shared.mjs). No editar aquí.
/** El código de una respuesta, junto por lenguaje. */
export interface CodeBlocks {
  html: string
  css: string
  js: string
}

const LANGUAGES: Record<string, keyof CodeBlocks> = {
  html: "html",
  htm: "html",
  css: "css",
  js: "js",
  javascript: "js"
}

// Un bloque ```lenguaje … ```; el último puede seguir abierto mientras se escribe.
const FENCE = /```([\w-]*)[^\n]*\n([\s\S]*?)(?:```|$)/g

/** Junta los bloques html, css y js de una respuesta en Markdown. */
export function extractCode(markdown: string): CodeBlocks {
  const blocks: CodeBlocks = { html: "", css: "", js: "" }
  for (const match of markdown.matchAll(FENCE)) {
    const language = LANGUAGES[match[1].toLowerCase()]
    if (language) blocks[language] += `${match[2].trim()}\n`
  }
  return blocks
}

/** Los bloques otra vez en Markdown (html, css y js, en orden): la vista Código. */
export function codeMarkdown(blocks: CodeBlocks): string {
  return (["html", "css", "js"] as const)
    .filter((language) => blocks[language])
    .map((language) => "```" + `${language}\n${blocks[language]}` + "```")
    .join("\n\n")
}

export function hasPreview(blocks: CodeBlocks): boolean {
  return Boolean(blocks.html.trim() || blocks.css.trim())
}

/**
 * Mete el CSS y el JS en el HTML. Escapa "</script>" para que no cierre la
 * etiqueta antes de tiempo.
 */
export function buildPreview({ html, css, js }: CodeBlocks): string {
  const style = css.trim() ? `<style>\n${css}</style>` : ""
  const script = js.trim()
    ? `<script>\n${js.replace(/<\/script/gi, "<\\/script")}</script>`
    : ""

  if (/<html[\s>]/i.test(html)) {
    const withStyle = /<\/head>/i.test(html)
      ? html.replace(/<\/head>/i, `${style}</head>`)
      : `${style}${html}`
    return /<\/body>/i.test(withStyle)
      ? withStyle.replace(/<\/body>/i, `${script}</body>`)
      : `${withStyle}${script}`
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${style}
</head>
<body>
${html}
${script}
</body>
</html>`
}
