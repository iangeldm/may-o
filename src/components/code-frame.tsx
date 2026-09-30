"use client"

import { type ReactNode, useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { CodeBlock } from "streamdown"

// El nombre que se lee arriba del bloque ("ts" → "TypeScript").
const LANGUAGE_NAMES: Record<string, string> = {
  ts: "TypeScript",
  typescript: "TypeScript",
  tsx: "TSX",
  js: "JavaScript",
  javascript: "JavaScript",
  jsx: "JSX",
  py: "Python",
  python: "Python",
  html: "HTML",
  css: "CSS",
  json: "JSON",
  sql: "SQL",
  md: "Markdown",
  markdown: "Markdown",
  yaml: "YAML",
  yml: "YAML",
  bash: "Terminal",
  sh: "Terminal",
  shell: "Terminal",
  zsh: "Terminal",
  console: "Terminal",
  terminal: "Terminal",
  powershell: "PowerShell",
  go: "Go",
  rust: "Rust",
  java: "Java",
  php: "PHP",
  ruby: "Ruby",
  swift: "Swift",
  kotlin: "Kotlin",
  c: "C",
  cpp: "C++",
  cs: "C#",
  csharp: "C#"
}

interface CodeFrameProps {
  code: string
  language: string
  /** Aún se está escribiendo (sin botón de copiar hasta terminar). */
  isIncomplete?: boolean
  /** Botones extra a la derecha del encabezado (p. ej. Código / Vista previa). */
  actions?: ReactNode
  /** Lo que se ve en lugar del código (p. ej. la vista previa del HTML). */
  children?: ReactNode
  /** Sin encabezado: cuando quien lo muestra ya tiene título y copiar. */
  bare?: boolean
}

/**
 * Un bloque de código como una sola superficie: una línea con el lenguaje y
 * sus acciones, y el código debajo, sin tarjetas adentro ni números de línea.
 */
export function CodeFrame({
  code,
  language,
  isIncomplete = false,
  actions,
  children,
  bare = false
}: CodeFrameProps) {
  const name = LANGUAGE_NAMES[language] ?? (language.toUpperCase() || "Código")

  return (
    <figure className="code-frame group/code">
      {!bare && (
        <figcaption className="flex h-10 items-center gap-2 pr-1.5 pl-4">
          <span className="flex-1 truncate text-xs font-medium text-muted-foreground">
            {name}
          </span>
          {actions}
          {!isIncomplete && <CopyCodeButton code={code} />}
        </figcaption>
      )}
      {children ?? (
        <CodeBlock
          code={code}
          language={language}
          isIncomplete={isIncomplete}
          lineNumbers={false}
        />
      )}
    </figure>
  )
}

/** Un comando de una línea: `$`, el comando y copiar, en una sola fila. */
export function CommandFrame({ command }: { command: string }) {
  return (
    <div className="code-frame flex items-center gap-3 py-1.5 pr-1.5 pl-4">
      <span
        aria-hidden
        className="font-mono text-[13px] text-muted-foreground select-none"
      >
        $
      </span>
      <code className="min-w-0 flex-1 overflow-x-auto font-mono text-[13px] whitespace-pre">
        {command}
      </code>
      <CopyCodeButton
        code={command}
        label="Copiar comando"
      />
    </div>
  )
}

function CopyCodeButton({
  code,
  label = "Copiar código"
}: {
  code: string
  label?: string
}) {
  const [copied, setCopied] = useState(false)

  function copy() {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copiado" : label}
      title={copied ? "Copiado" : label}
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {copied ? (
        <CheckIcon className="size-3.5" />
      ) : (
        <CopyIcon className="size-3.5" />
      )}
    </button>
  )
}
