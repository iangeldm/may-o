import { describe, expect, it } from "vitest"
import type { DoctorReport } from "../types"
import { bootFailurePage, escapeHtml } from "./boot-failure-page"
import {
  formatDoctorReport,
  redact,
  tailLines,
  worstStatus
} from "./doctor-report"

const REPORT: DoctorReport = {
  createdAt: "2026-10-13T10:00:00.000Z",
  version: "0.5.0",
  platform: "win32 10.0.26300 (x64)",
  checks: [
    {
      id: "server",
      label: "Servidor local",
      status: "fail",
      detail: "No responde",
      hint: "Reintenta"
    },
    {
      id: "api",
      label: "May-O Server",
      status: "ok",
      detail: "120 ms",
      hint: "nunca se ve"
    },
    { id: "mic", label: "Micrófono", status: "warn", detail: "Sin permiso" }
  ],
  log: "Error: EADDRINUSE"
}

describe("redact", () => {
  it("hides the home folder in both slash styles", () => {
    const home = "C:\\Users\\Ana"
    expect(redact("C:\\Users\\Ana\\AppData\\May-O", home)).toBe(
      "~\\AppData\\May-O"
    )
    expect(redact("C:/Users/Ana/x.db", home)).toBe("~/x.db")
  })

  it("hides tokens, JWTs and API keys", () => {
    const text = redact(
      "Authorization: Bearer abcdefghijklmnop ?access_token=xyz123&a=1 eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.abcdefgh sk-or-v1-0123456789abcdef",
      ""
    )
    expect(text).not.toContain("abcdefghijklmnop")
    expect(text).not.toContain("xyz123")
    expect(text).not.toContain("eyJhbGciOiJIUzI1")
    expect(text).not.toContain("0123456789abcdef")
    expect(text).toContain("a=1")
  })
})

describe("tailLines", () => {
  it("keeps the last non-empty lines", () => {
    expect(tailLines("a\n\nb\r\nc\n", 2)).toBe("b\nc")
  })
})

describe("worstStatus", () => {
  it("fail beats warn beats ok", () => {
    expect(worstStatus(REPORT.checks)).toBe("fail")
    expect(worstStatus(REPORT.checks.slice(1))).toBe("warn")
    expect(worstStatus([])).toBe("ok")
  })
})

describe("formatDoctorReport", () => {
  it("lists every check and shows hints only when something is wrong", () => {
    const text = formatDoctorReport(REPORT)
    expect(text).toContain("May-O 0.5.0")
    expect(text).toContain("✘ Servidor local: No responde (Reintenta)")
    expect(text).toContain("✔ May-O Server: 120 ms")
    expect(text).not.toContain("nunca se ve")
    expect(text).toContain("```\nError: EADDRINUSE\n```")
  })
})

describe("bootFailurePage", () => {
  it("escapes what comes from the system", () => {
    const page = bootFailurePage("<script>alert(1)</script>", {
      ...REPORT,
      log: "<img src=x onerror=alert(1)>"
    })
    expect(page).not.toContain("<script>alert(1)")
    expect(page).not.toContain("<img src=x")
    expect(page).toContain("&lt;script&gt;")
    expect(page).toContain("Content-Security-Policy")
  })

  it("escapeHtml covers quotes", () => {
    expect(escapeHtml(`"a" & 'b'`)).toBe("&quot;a&quot; &amp; &#39;b&#39;")
  })
})
