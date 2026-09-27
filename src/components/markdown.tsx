"use client"

import { type ComponentProps, createContext, useContext, useState } from "react"
import { createCodePlugin } from "@streamdown/code"
import { EyeIcon, XIcon } from "lucide-react"
import {
  CodeBlock,
  type Components,
  Streamdown,
  useIsCodeFenceIncomplete
} from "streamdown"
import {
  InlineCitation,
  InlineCitationCard,
  InlineCitationCardBody,
  InlineCitationCardTrigger,
  InlineCitationSource,
  InlineCitationText
} from "@/components/ai-elements/inline-citation"
import {
  Snippet,
  SnippetAddon,
  SnippetCopyButton,
  SnippetInput,
  SnippetText
} from "@/components/ai-elements/snippet"
import { Terminal } from "@/components/ai-elements/terminal"
import {
  WebPreview,
  WebPreviewBody,
  WebPreviewNavigation,
  WebPreviewNavigationButton
} from "@/components/ai-elements/web-preview"

// Resaltado de código: el de Vercel en claro, Tokyo Night en oscuro.
const PLUGINS = {
  code: createCodePlugin({ themes: ["github-light", "tokyo-night"] })
}

// Lenguajes que se muestran como terminal.
const SHELL = [
  "bash",
  "sh",
  "shell",
  "zsh",
  "console",
  "terminal",
  "powershell"
]

/**
 * Markdown de una respuesta: enlaces con cita, comandos como terminal y HTML
 * con vista previa.
 */
export function Markdown({
  text,
  isWriting
}: {
  text: string
  isWriting: boolean
}) {
  return (
    <Streamdown
      className="markdown"
      isAnimating={isWriting}
      controls={false}
      plugins={PLUGINS}
      components={COMPONENTS}
    >
      {text}
    </Streamdown>
  )
}

/** Solo el código resaltado: sin terminal ni vista previa (p. ej. un archivo entero). */
export function CodeView({
  code,
  language,
  isWriting
}: {
  code: string
  language: string
  isWriting: boolean
}) {
  // Una cerca con más ` que las que haya dentro, para que no se corte antes.
  const longest = Math.max(
    0,
    ...(code.match(/`+/g) ?? []).map((run) => run.length)
  )
  const fence = "`".repeat(Math.max(3, longest + 1))

  return (
    <Streamdown
      className="markdown"
      isAnimating={isWriting}
      controls={false}
      plugins={PLUGINS}
    >
      {`${fence}${language}\n${code}\n${fence}`}
    </Streamdown>
  )
}

const COMPONENTS = { a: Link, code: Code, pre: Pre } as Components

// `true` dentro de un bloque ``` (`<pre>`); fuera, el código va en línea.
const InBlock = createContext(false)

function Link({ href = "", children }: ComponentProps<"a">) {
  if (!/^https?:\/\//.test(href)) return <a href={href}>{children}</a>

  const title = typeof children === "string" ? children : new URL(href).host

  return (
    <InlineCitation>
      <InlineCitationText>
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
        >
          {children}
        </a>
      </InlineCitationText>
      <InlineCitationCard>
        <InlineCitationCardTrigger sources={[href]} />
        <InlineCitationCardBody className="rounded-xl">
          <InlineCitationSource
            title={title}
            url={href}
            className="p-4"
          />
        </InlineCitationCardBody>
      </InlineCitationCard>
    </InlineCitation>
  )
}

/** Cada bloque de código trae su propio marco: sin <pre>. */
function Pre({ children }: ComponentProps<"pre">) {
  return <InBlock value>{children}</InBlock>
}

/**
 * En línea → <code>; en bloque: shell → Snippet o Terminal, HTML → vista
 * previa.
 */
function Code({ className, children }: ComponentProps<"code">) {
  const isIncomplete = useIsCodeFenceIncomplete()
  const inBlock = useContext(InBlock)
  if (!inBlock) return <code className={className}>{children}</code>
  const language = /language-([\w-]+)/.exec(className ?? "")?.[1] ?? ""
  const code = String(children ?? "").replace(/\n$/, "")

  if (SHELL.includes(language)) {
    if (!code.includes("\n")) {
      const command = code.replace(/^\$\s*/, "")
      return (
        <Snippet
          code={command}
          className="h-10 rounded-xl border-transparent bg-sidebar dark:bg-sidebar"
        >
          <SnippetAddon>
            <SnippetText>$</SnippetText>
          </SnippetAddon>
          <SnippetInput aria-label="Comando" />
          <SnippetAddon align="inline-end">
            <SnippetCopyButton />
          </SnippetAddon>
        </Snippet>
      )
    }
    return (
      <Terminal
        output={code}
        isStreaming={isIncomplete}
      />
    )
  }

  if (language === "html") {
    return (
      <HtmlBlock
        code={code}
        isIncomplete={isIncomplete}
      />
    )
  }

  return (
    <CodeBlock
      code={code}
      language={language}
      isIncomplete={isIncomplete}
    />
  )
}

/** Solo `allow-scripts`: el HTML del modelo no puede leer esta página. */
function HtmlBlock({
  code,
  isIncomplete
}: {
  code: string
  isIncomplete: boolean
}) {
  const [showPreview, setShowPreview] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      <CodeBlock
        code={code}
        language="html"
        isIncomplete={isIncomplete}
      />

      {!isIncomplete && !showPreview && (
        <button
          type="button"
          onClick={() => setShowPreview(true)}
          className="flex w-fit items-center gap-1.5 rounded-lg bg-sidebar px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
        >
          <EyeIcon className="size-4" />
          Ver vista previa
        </button>
      )}

      {showPreview && (
        <WebPreview className="h-80">
          <WebPreviewNavigation className="py-1 pr-1 pl-3">
            <span className="flex-1 text-xs font-medium text-muted-foreground">
              Vista previa · HTML
            </span>
            <WebPreviewNavigationButton
              tooltip="Cerrar vista previa"
              aria-label="Cerrar vista previa"
              onClick={() => setShowPreview(false)}
            >
              <XIcon className="size-4" />
            </WebPreviewNavigationButton>
          </WebPreviewNavigation>
          <WebPreviewBody
            srcDoc={code}
            sandbox="allow-scripts"
            className="bg-white"
          />
        </WebPreview>
      )}
    </div>
  )
}
