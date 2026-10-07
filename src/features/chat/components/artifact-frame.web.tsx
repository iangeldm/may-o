import { createElement } from "react"

/*
 * En la web, el mismo iframe aislado que may-o (artifact-panel.tsx): sin
 * `allow-same-origin`, así que no puede leer la app ni la sesión.
 */
const SANDBOX = {
  html: "allow-scripts allow-modals allow-forms",
  markdown: "allow-popups allow-popups-to-escape-sandbox"
}

export function ArtifactFrame({
  html,
  scripts,
  title
}: {
  html: string
  scripts: boolean
  title: string
}) {
  return createElement("iframe", {
    title,
    srcDoc: html,
    sandbox: scripts ? SANDBOX.html : SANDBOX.markdown,
    style: { flex: 1, width: "100%", height: "100%", border: 0 }
  })
}
