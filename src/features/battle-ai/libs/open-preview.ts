/** `"` y `&` escapados para meter el HTML dentro de un atributo. */
function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
}

/**
 * La página de la pestaña nueva: el resultado va en un iframe con
 * `sandbox="allow-scripts"`, así el código del modelo corre pero no puede leer
 * esta app (sus cookies ni su sesión).
 */
export function previewTabHtml(page: string, title: string): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeAttribute(title)}</title>
<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style>
</head>
<body>
<iframe sandbox="allow-scripts" title="${escapeAttribute(title)}" srcdoc="${escapeAttribute(page)}"></iframe>
</body>
</html>`
}

/**
 * Abre la página que escribió el modelo en una pestaña nueva, aislada. El
 * enlace temporal se libera un minuto después (la pestaña ya cargó).
 */
export function openPreviewTab(page: string, title: string): void {
  const blob = new Blob([previewTabHtml(page, title)], { type: "text/html" })
  const url = URL.createObjectURL(blob)
  window.open(url, "_blank", "noopener")
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
