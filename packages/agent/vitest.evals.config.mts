import { defineConfig } from "vitest/config"
import { markdownAsText } from "./vitest.config.mts"

/*
 * Las evals del motor (src/evals/*.eval.ts): `pnpm eval`
 * repite las grabaciones. Para grabar: MAYO_EVAL_TOKEN, MAYO_EVAL_MODEL y,
 * si no es producción, MAYO_API_URL (ver evals/recorder.ts).
 */
export default defineConfig({
  plugins: [markdownAsText],
  test: {
    include: ["src/evals/**/*.eval.ts"]
  }
})
