import "server-only"
import { extractText as extractPdfText, getDocumentProxy } from "unpdf"
import type { DocumentKind } from "./file-types"

/** El texto de un documento: PDF con `unpdf`; el resto se lee tal cual. */
export async function extractText(
  file: Blob,
  kind: DocumentKind
): Promise<string> {
  if (kind === "text") return file.text()

  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
  const { text } = await extractPdfText(pdf, { mergePages: true })
  return text
}
