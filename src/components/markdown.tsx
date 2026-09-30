"use client"

import { type ComponentProps, createContext, useContext, useState } from "react"
import { createCodePlugin } from "@streamdown/code"
import {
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
import { CodeFrame, CommandFrame } from "@/components/code-frame"

// Resaltado de código: el que traen AI Elements y Streamdown (GitHub claro y oscuro).
const PLUGINS = {
  code: createCodePlugin({ themes: ["github-light", "github-dark"] })
}

// Lenguajes de terminal: un comando suelto se muestra con `$` y copiar.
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
 * Markdown de una respuesta: enlaces con cita y cada bloque de código como una
 * sola superficie (el HTML, con su vista previa).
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

/**
 * Solo el código resaltado, sin encabezado (quien lo muestra ya tiene título
 * y copiar): un archivo entero, un artefacto, un manifiesto.
 */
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
      components={BARE_COMPONENTS}
    >
      {`${fence}${language}\n${code}\n${fence}`}
    </Streamdown>
  )
}

const COMPONENTS = { a: Link, code: Code, pre: Pre } as Components
const BARE_COMPONENTS = { code: BareCode, pre: Pre } as Components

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

/** El lenguaje y el texto de un bloque ```. */
function blockOf({ className, children }: ComponentProps<"code">) {
  return {
    language: /language-([\w-]+)/.exec(className ?? "")?.[1] ?? "",
    code: String(children ?? "").replace(/\n$/, "")
  }
}

/** En línea → <code>; un comando suelto → `$` y copiar; HTML → con vista previa. */
function Code(props: ComponentProps<"code">) {
  const isIncomplete = useIsCodeFenceIncomplete()
  const inBlock = useContext(InBlock)
  if (!inBlock) return <code className={props.className}>{props.children}</code>
  const { language, code } = blockOf(props)

  if (SHELL.includes(language) && !code.includes("\n") && !isIncomplete) {
    return <CommandFrame command={code.replace(/^\$\s*/, "")} />
  }
  if (language === "html") {
    return (
      <HtmlFrame
        code={code}
        isIncomplete={isIncomplete}
      />
    )
  }
  return (
    <CodeFrame
      code={code}
      language={language}
      isIncomplete={isIncomplete}
    />
  )
}

function BareCode(props: ComponentProps<"code">) {
  const isIncomplete = useIsCodeFenceIncomplete()
  const { language, code } = blockOf(props)

  return (
    <CodeFrame
      code={code}
      language={language}
      isIncomplete={isIncomplete}
      bare
    />
  )
}

/**
 * HTML: el mismo bloque, con Código / Vista previa en su encabezado. La vista
 * previa solo corre scripts: no puede leer esta página.
 */
function HtmlFrame({
  code,
  isIncomplete
}: {
  code: string
  isIncomplete: boolean
}) {
  const [view, setView] = useState<"code" | "preview">("code")
  const preview = view === "preview" && !isIncomplete

  return (
    <CodeFrame
      code={code}
      language="html"
      isIncomplete={isIncomplete}
      actions={
        !isIncomplete && (
          <div
            role="tablist"
            aria-label="Ver"
            className="mr-1 flex rounded-md bg-background p-0.5"
          >
            {(
              [
                ["code", "Código"],
                ["preview", "Vista previa"]
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={view === value}
                onClick={() => setView(value)}
                className="rounded px-2 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground aria-selected:bg-muted aria-selected:text-foreground"
              >
                {label}
              </button>
            ))}
          </div>
        )
      }
    >
      {preview ? (
        <div className="px-1.5 pb-1.5">
          <iframe
            title="Vista previa del HTML"
            srcDoc={code}
            sandbox="allow-scripts"
            className="h-80 w-full rounded-lg bg-white"
          />
        </div>
      ) : undefined}
    </CodeFrame>
  )
}
