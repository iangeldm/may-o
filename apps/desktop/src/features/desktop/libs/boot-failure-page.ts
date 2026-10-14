import type { DoctorReport, DoctorStatus } from "../types"

/*
 * La pantalla que se ve cuando el servidor local no arrancó: sin Next ni
 * React (no hay servidor que los sirva), una página sola en un data: URL. Los
 * botones llaman a `window.mayoDesktop` (preload) y el proceso principal solo
 * acepta esas acciones desde esta página en la ventana principal.
 */

const LABEL: Record<DoctorStatus, string> = {
  ok: "Bien",
  warn: "Aviso",
  fail: "Falla",
  info: "Info"
}

/** El HTML completo de la pantalla de fallo, ya con el diagnóstico. */
export function bootFailurePage(reason: string, report: DoctorReport): string {
  const rows = report.checks
    .map(
      (check) => `<li class="${check.status}">
  <span class="pill">${LABEL[check.status]}</span>
  <span class="name">${escapeHtml(check.label)}</span>
  <span class="detail">${escapeHtml(check.detail)}${
    check.hint && check.status !== "ok"
      ? `<em>${escapeHtml(check.hint)}</em>`
      : ""
  }</span>
</li>`
    )
    .join("\n")
  const log = report.log
    ? `<details><summary>Registro del servidor local</summary><pre>${escapeHtml(report.log)}</pre></details>`
    : ""

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>May-O no pudo arrancar</title>
<style>
:root{--bg:#fff;--fg:#0a0a0a;--muted:#f3f3f3;--muted-fg:#5c5c5c;--border:#e2e2e2;--fail:#c42b1c;--warn:#9a5b00;--ok:#17803d;--info:#1f5fd1;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#0b0b0b;--fg:#f2f2f2;--muted:#1a1a1a;--muted-fg:#a3a3a3;--border:#2a2a2a;--fail:#ff8a80;--warn:#f3c057;--ok:#6fd39a;--info:#8ab4ff}}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 "Segoe UI Variable","Segoe UI",system-ui,-apple-system,sans-serif}
.drag{height:56px;-webkit-app-region:drag}
main{max-width:640px;margin:0 auto;padding:8px 24px 48px}
h1{font-size:22px;margin:0 0 8px;font-weight:600}
p.reason{margin:0 0 24px;color:var(--muted-fg)}
ul{list-style:none;margin:0 0 24px;padding:0;display:flex;flex-direction:column;gap:6px}
li{display:grid;grid-template-columns:56px 160px 1fr;gap:12px;align-items:baseline;padding:10px 12px;border-radius:10px;background:var(--muted)}
.pill{font-size:12px;font-weight:600}
li.fail .pill{color:var(--fail)}li.warn .pill{color:var(--warn)}li.ok .pill{color:var(--ok)}li.info .pill{color:var(--info)}
.name{font-weight:500}
.detail{color:var(--muted-fg);word-break:break-word}
.detail em{display:block;font-style:normal;color:var(--fg);margin-top:2px}
.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button{font:inherit;font-weight:500;height:34px;padding:0 14px;border-radius:10px;border:0;background:var(--muted);color:var(--fg);cursor:pointer}
button:hover{filter:brightness(.95)}
button.primary{background:var(--fg);color:var(--bg)}
button:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
#status{color:var(--muted-fg);font-size:13px}
details{margin-top:24px}
summary{cursor:pointer;color:var(--muted-fg)}
pre{white-space:pre-wrap;word-break:break-all;font:12px/1.5 ui-monospace,Consolas,monospace;background:var(--muted);padding:12px;border-radius:10px;max-height:320px;overflow:auto}
@media (max-width:560px){li{grid-template-columns:1fr}}
</style>
</head>
<body>
<div class="drag"></div>
<main>
<h1>May-O no pudo arrancar</h1>
<p class="reason">${escapeHtml(reason)}</p>
<ul>
${rows}
</ul>
<div class="actions">
<button class="primary" id="retry">Reintentar</button>
<button id="copy">Copiar diagnóstico</button>
<button id="logs">Abrir registros</button>
<button id="quit">Salir</button>
<span id="status" role="status"></span>
</div>
${log}
</main>
<script>
const desktop = window.mayoDesktop
const status = document.getElementById("status")
document.getElementById("retry").onclick = () => { status.textContent = "Reintentando…"; desktop.bootAction("retry") }
document.getElementById("logs").onclick = () => desktop.bootAction("logs")
document.getElementById("quit").onclick = () => desktop.bootAction("quit")
document.getElementById("copy").onclick = async () => {
  await desktop.copyDoctor()
  status.textContent = "Copiado. Pégalo en un issue o mándanoslo."
}
</script>
</body>
</html>`
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}
