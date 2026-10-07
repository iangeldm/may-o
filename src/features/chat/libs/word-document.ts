import {
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType
} from "docx"
import { type Token, type Tokens, marked } from "marked"

/*
 * Un documento (artefacto Markdown) como archivo de Word, en el navegador: el
 * modelo solo escribe texto, así que el .docx se arma aquí al descargarlo. Se
 * carga con `import()` al pedirlo, para no sumar `docx` al chat.
 */

type Inline = TextRun | ExternalHyperlink
type Block = Paragraph | Table
type RunStyle = {
  bold?: boolean
  italics?: boolean
  strike?: boolean
  code?: boolean
}

const MONO = "Consolas"
const HEADINGS = [
  HeadingLevel.HEADING_1,
  HeadingLevel.HEADING_2,
  HeadingLevel.HEADING_3,
  HeadingLevel.HEADING_4,
  HeadingLevel.HEADING_5,
  HeadingLevel.HEADING_6
]

/** El documento como archivo de Word (.docx). */
export async function wordDocument(
  markdown: string,
  title: string
): Promise<Blob> {
  const document = new Document({
    title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    numbering: {
      config: [
        {
          reference: "numbered",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            style: {
              paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } }
            }
          }))
        }
      ]
    },
    sections: [{ children: markdownBlocks(markdown) }]
  })
  return Packer.toBlob(document)
}

/** Los bloques de Word (párrafos y tablas) de un texto en Markdown. */
export function markdownBlocks(markdown: string): Block[] {
  const lists = { count: 0 }
  return marked
    .lexer(markdown, { gfm: true })
    .flatMap((token) => block(token, lists))
}

// Un bloque de Markdown → uno o varios de Word. `lists` numera cada lista aparte.
function block(token: Token, lists: { count: number }, indent = 0): Block[] {
  switch (token.type) {
    case "heading": {
      const { depth, tokens } = token as Tokens.Heading
      return [
        new Paragraph({
          heading: HEADINGS[depth - 1],
          children: inline(tokens)
        })
      ]
    }
    case "paragraph":
      return [
        new Paragraph({
          children: inline((token as Tokens.Paragraph).tokens),
          indent: indent ? { left: indent } : undefined
        })
      ]
    case "list":
      return listItems(token as Tokens.List, lists, 0)
    case "table":
      return [table(token as Tokens.Table)]
    case "blockquote":
      return (token as Tokens.Blockquote).tokens.flatMap((inner) =>
        block(inner, lists, indent + 567)
      )
    case "code":
      return (token as Tokens.Code).text.split("\n").map(
        (line) =>
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: "F3F3F3", color: "auto" },
            spacing: { after: 0 },
            children: [new TextRun({ text: line || " ", font: MONO, size: 20 })]
          })
      )
    case "hr":
      return [new Paragraph({ thematicBreak: true, children: [] })]
    case "text": {
      const { tokens, text } = token as Tokens.Text
      return [
        new Paragraph({
          children: tokens ? inline(tokens) : [new TextRun(text)]
        })
      ]
    }
    default:
      return []
  }
}

function listItems(
  list: Tokens.List,
  lists: { count: number },
  level: number
): Block[] {
  const instance = lists.count++
  return list.items.flatMap((item) => {
    const [first, ...rest] = item.tokens
    const firstTokens =
      first && "tokens" in first && first.tokens ? first.tokens : []
    const paragraph = new Paragraph({
      children: inline(firstTokens),
      ...(list.ordered
        ? { numbering: { reference: "numbered", level, instance } }
        : { bullet: { level } })
    })
    const nested = rest.flatMap((token) =>
      token.type === "list"
        ? listItems(token as Tokens.List, lists, Math.min(level + 1, 2))
        : block(token, lists, 720 * (level + 1))
    )
    return [paragraph, ...nested]
  })
}

function table(token: Tokens.Table): Table {
  const row = (cells: Tokens.TableCell[], header: boolean) =>
    new TableRow({
      tableHeader: header,
      children: cells.map(
        (cell) =>
          new TableCell({
            shading: header
              ? { type: ShadingType.CLEAR, fill: "F0F0F0", color: "auto" }
              : undefined,
            children: [
              new Paragraph({ children: inline(cell.tokens, { bold: header }) })
            ]
          })
      )
    })

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      row(token.header, true),
      ...token.rows.map((cells) => row(cells, false))
    ]
  })
}

// Texto con formato: negrita, cursiva, tachado, código y enlaces.
function inline(tokens: Token[] = [], style: RunStyle = {}): Inline[] {
  return tokens.flatMap((token): Inline[] => {
    switch (token.type) {
      case "strong":
        return inline((token as Tokens.Strong).tokens, { ...style, bold: true })
      case "em":
        return inline((token as Tokens.Em).tokens, { ...style, italics: true })
      case "del":
        return inline((token as Tokens.Del).tokens, { ...style, strike: true })
      case "codespan":
        return [run((token as Tokens.Codespan).text, { ...style, code: true })]
      case "br":
        return [new TextRun({ break: 1 })]
      case "link": {
        const link = token as Tokens.Link
        return [
          new ExternalHyperlink({
            link: link.href,
            children: [new TextRun({ text: link.text, style: "Hyperlink" })]
          })
        ]
      }
      case "image":
        return [run((token as Tokens.Image).text, style)]
      case "text": {
        const text = token as Tokens.Text
        return text.tokens
          ? inline(text.tokens, style)
          : [run(text.text, style)]
      }
      case "escape":
        return [run((token as Tokens.Escape).text, style)]
      default:
        return "text" in token && typeof token.text === "string"
          ? [run(token.text, style)]
          : []
    }
  })
}

function run(text: string, { bold, italics, strike, code }: RunStyle) {
  return new TextRun({
    text: decodeEntities(text),
    bold,
    italics,
    strike,
    ...(code ? { font: MONO, size: 20 } : {})
  })
}

// marked deja algunos caracteres como entidades HTML (&amp;, &quot;…).
function decodeEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
}
