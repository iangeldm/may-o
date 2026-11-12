import { describe, expect, it } from "vitest"
import { isOutward, outwardName } from "./external"

/* Con turno contaminado, lo que cambia algo o sale del equipo pregunta. */

describe("isOutward", () => {
  it.each([
    // Nombres reales de conectores: el verbo no va al principio.
    "slack__slack_send_message",
    "slack__slack_post_message",
    "notion__notion-create-pages",
    "gmail__gmail_send",
    "gmail__send_message",
    "github__create_issue",
    "github__merge_pull_request",
    "local_mi_servidor__sendMessage",
    "calendar__events_update",
    "drive__files_delete",
    "linear__save_issue",
    // Del computador.
    "pc_power",
    "browser_click"
  ])("%s pregunta", (name) => {
    expect(isOutward(name)).toBe(true)
  })

  it.each([
    "gmail__read_message",
    "gmail__search_threads",
    "notion__notion-fetch",
    "deepwiki__ask_question",
    "github__get_issue",
    "drive__list_files",
    "pc_open_app",
    "browser_snapshot",
    "fs_read",
    // Una palabra que solo contiene un verbo no cuenta.
    "drive__get_settings",
    "calendar__start_time"
  ])("%s no", (name) => {
    expect(isOutward(name)).toBe(false)
  })

  it("en tool_call mira el conector de adentro", () => {
    expect(
      isOutward(outwardName("tool_call", { name: "slack__slack_send_message" }))
    ).toBe(true)
    expect(isOutward(outwardName("tool_call", { name: 3 }))).toBe(false)
  })
})
