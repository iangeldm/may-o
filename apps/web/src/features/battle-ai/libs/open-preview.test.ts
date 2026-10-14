import { describe, expect, it } from "vitest"
import { previewTabHtml } from "./open-preview"

describe("previewTabHtml", () => {
  it("mete la página en un iframe aislado y escapa el HTML", () => {
    const html = previewTabHtml('<p class="a">Hola & chao</p>', "Gemma")
    expect(html).toContain('sandbox="allow-scripts"')
    expect(html).toContain(
      'srcdoc="<p class=&quot;a&quot;>Hola &amp; chao</p>"'
    )
    expect(html).not.toContain("allow-same-origin")
  })
})
