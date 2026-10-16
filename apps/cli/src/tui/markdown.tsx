import { Box, Text } from "ink"
import { type Token, type Tokens, lexer } from "marked"
import { type ReactNode, memo } from "react"
import { type Theme, useTheme } from "./theme"

/*
 * El markdown de las respuestas dibujado en la terminal: títulos en negrita,
 * listas, citas, tablas simples y el código en un bloque con fondo. Lo que
 * no se entiende queda como texto.
 */

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const theme = useTheme()
  let tokens: Token[]
  try {
    tokens = lexer(text)
  } catch {
    return <Text color={theme.fg}>{text}</Text>
  }
  return <Box flexDirection="column">{blocks(tokens, theme)}</Box>
})

function blocks(tokens: Token[], theme: Theme): ReactNode[] {
  const out: ReactNode[] = []
  tokens.forEach((token, index) => {
    const node = block(token, theme, index)
    if (node) out.push(node)
  })
  return out
}

function block(token: Token, theme: Theme, key: number): ReactNode {
  switch (token.type) {
    case "space":
      return null
    case "heading": {
      const heading = token as Tokens.Heading
      return (
        <Box
          key={key}
          marginTop={key === 0 ? 0 : 1}
        >
          <Text
            bold
            color={theme.fg}
            underline={heading.depth === 1}
          >
            {inline(heading.tokens, theme)}
          </Text>
        </Box>
      )
    }
    case "paragraph":
      return (
        <Box
          key={key}
          marginTop={key === 0 ? 0 : 1}
        >
          <Text color={theme.fg}>
            {inline((token as Tokens.Paragraph).tokens, theme)}
          </Text>
        </Box>
      )
    case "text": {
      const textToken = token as Tokens.Text
      return (
        <Text
          key={key}
          color={theme.fg}
        >
          {textToken.tokens ? inline(textToken.tokens, theme) : textToken.text}
        </Text>
      )
    }
    case "code": {
      const code = token as Tokens.Code
      return (
        <Box
          key={key}
          flexDirection="column"
          marginTop={key === 0 ? 0 : 1}
          backgroundColor={theme.surface}
          paddingX={1}
        >
          {code.lang ? <Text color={theme.faint}>{code.lang}</Text> : null}
          <Text color={theme.fg}>{code.text}</Text>
        </Box>
      )
    }
    case "blockquote":
      return (
        <Box
          key={key}
          marginTop={key === 0 ? 0 : 1}
          borderStyle="single"
          borderTop={false}
          borderRight={false}
          borderBottom={false}
          borderLeftColor={theme.faint}
          paddingLeft={1}
          flexDirection="column"
        >
          {blocks((token as Tokens.Blockquote).tokens, theme)}
        </Box>
      )
    case "list": {
      const list = token as Tokens.List
      const start = typeof list.start === "number" ? list.start : 1
      return (
        <Box
          key={key}
          flexDirection="column"
          marginTop={key === 0 ? 0 : 1}
        >
          {list.items.map((item, index) => (
            <Box key={index}>
              <Box
                flexShrink={0}
                width={list.ordered ? String(start + index).length + 2 : 2}
              >
                <Text color={theme.muted}>
                  {item.task
                    ? item.checked
                      ? "☑"
                      : "☐"
                    : list.ordered
                      ? `${start + index}.`
                      : "•"}
                </Text>
              </Box>
              <Box flexDirection="column">
                {item.tokens.map((child, childIndex) =>
                  child.type === "text" ? (
                    <Text
                      key={childIndex}
                      color={theme.fg}
                    >
                      {(child as Tokens.Text).tokens
                        ? inline((child as Tokens.Text).tokens!, theme)
                        : (child as Tokens.Text).text}
                    </Text>
                  ) : (
                    block(child, theme, childIndex + 1)
                  )
                )}
              </Box>
            </Box>
          ))}
        </Box>
      )
    }
    case "table": {
      const table = token as Tokens.Table
      const cells = [table.header, ...table.rows].map((row) =>
        row.map((cell) => cell.text)
      )
      const widths = table.header.map((_, column) =>
        Math.min(40, Math.max(...cells.map((row) => row[column]?.length ?? 0)))
      )
      const line = (row: string[]) =>
        row
          .map((cell, column) => cell.slice(0, 40).padEnd(widths[column] ?? 0))
          .join("  ")
      return (
        <Box
          key={key}
          flexDirection="column"
          marginTop={key === 0 ? 0 : 1}
        >
          <Text
            bold
            color={theme.fg}
          >
            {line(cells[0] ?? [])}
          </Text>
          {cells.slice(1).map((row, index) => (
            <Text
              key={index}
              color={theme.fg}
            >
              {line(row)}
            </Text>
          ))}
        </Box>
      )
    }
    case "hr":
      return (
        <Box
          key={key}
          marginTop={1}
        >
          <Text color={theme.faint}>{"─".repeat(24)}</Text>
        </Box>
      )
    case "html":
      return (
        <Text
          key={key}
          color={theme.muted}
        >
          {(token as Tokens.HTML).text.trim()}
        </Text>
      )
    default:
      return "raw" in token && typeof token.raw === "string" ? (
        <Text
          key={key}
          color={theme.fg}
        >
          {token.raw.trim()}
        </Text>
      ) : null
  }
}

function inline(tokens: Token[] | undefined, theme: Theme): ReactNode[] {
  return (tokens ?? []).map((token, index) => {
    switch (token.type) {
      case "strong":
        return (
          <Text
            key={index}
            bold
          >
            {inline((token as Tokens.Strong).tokens, theme)}
          </Text>
        )
      case "em":
        return (
          <Text
            key={index}
            italic
          >
            {inline((token as Tokens.Em).tokens, theme)}
          </Text>
        )
      case "del":
        return (
          <Text
            key={index}
            strikethrough
          >
            {inline((token as Tokens.Del).tokens, theme)}
          </Text>
        )
      case "codespan":
        return (
          <Text
            key={index}
            color={theme.info}
          >
            {unescape((token as Tokens.Codespan).text)}
          </Text>
        )
      case "link": {
        const link = token as Tokens.Link
        const label = link.text
        return (
          <Text key={index}>
            <Text underline>{inline(link.tokens, theme)}</Text>
            {label !== link.href ? (
              <Text color={theme.muted}> ({link.href})</Text>
            ) : null}
          </Text>
        )
      }
      case "br":
        return "\n"
      case "text": {
        const text = token as Tokens.Text
        return text.tokens ? (
          <Text key={index}>{inline(text.tokens, theme)}</Text>
        ) : (
          unescape(text.text)
        )
      }
      case "escape":
        return (token as Tokens.Escape).text
      default:
        return "raw" in token ? String(token.raw) : ""
    }
  })
}

/** marked escapa &, <, > y comillas en el texto; en la terminal van tal cual. */
function unescape(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
}
