# may-o-cli

`mayo`: the May-O agent in the terminal. One command for both faces: the TUI (Ink) and `mayo -p` without UI. Read `../docs/TODO.md` (Parte 2, fase D) for what comes next; `mayo serve` (D4) and `mayo gateway` (D5) will be subcommands here.
Answer the user in Spanish; code comments and UI text are in Spanish too.

## Layout

```
src/main.tsx        args (node:util parseArgs) → TUI, -p, setup, login, logout, doctor
src/turn.ts         one agent turn: same steps as the desktop's app/api/work/route.ts, no HTTP
                    (save question, profile, prepareHistory, shadow-git snapshot, runAgent →
                    createUIMessageStream → readUIMessageStream). Pauses on approvals and on
                    clarify/plan_exit; answerApproval / answerTool / answerPlan + runTurn() continue.
src/session.ts      threads in the engine's SQLite (<home>/data/mayo.db): one project per folder,
                    `-c` = last thread there; "Sí, siempre" rules (store meta permissionRules)
src/host.ts         the AgentHost (surface "tui"; interactive=false for -p)
src/models.ts       model per turn: local (OpenAI-compatible) · own key · May-O account (wire stream)
src/providers.ts    provider catalog (same ids as the desktop)
src/secrets.ts      keys + session in the OS keyring (@napi-rs/keyring); env vars win
src/account.ts      sign in with email/password, refresh, api()
src/config.ts       <home>/config.json (model, mode, local base URLs; never secrets), mayoHome()
src/headless.ts     mayo -p: stdout text, tool lines on stderr, --json, stdin pipe
src/doctor.ts       checks (Node+SQLite, data dir, keyring, model, account, server, shell, git, trash)
src/commands.ts     /commands; mentions.ts @files; tool-text.ts one-line tool text + diffs
src/tui/            Ink components only (app, composer, message-view, prompts, setup)
```

`<home>` = `MAYO_HOME` or `%APPDATA%\mayo` · `~/Library/Application Support/mayo` · `$XDG_DATA_HOME/mayo`.

## Rules

1. The engine does the work; this repo only drives it. Anything a second face (D4 serve, D5 gateway) will need goes in `turn.ts`/`session.ts`, not in `tui/`.
2. `src/tui/` only draws: no model SDKs (ESLint), no store writes except through `session.ts`/`turn.ts`.
3. Secrets only in the keyring or env vars, never in `config.json` or logs.
4. Ink's `<Static>` only appends: never replace `items`, add to them.
5. Tests use `scriptedModel` from `@may-o/agent/testing`, `MAYO_HOME` in a temp dir and `MAYO_NO_KEYRING=1` (vitest.config.mts).

## Engine

`@may-o/agent` comes from `file:../may-o-agent` and `scripts/sync-agent.mjs` re-copies its `src/` before `build`, `dev`, `check` and `test` (pnpm never re-copies a `file:` dependency). `nodeLinker: hoisted` so the copied engine finds its dependencies. `scripts/build.mjs` bundles the engine (TS + `.md` as text) into `dist/mayo.js`; every other dependency stays external. CI clones `may-o-agent` next to this repo (`MAYO_AGENT_REF`).

## Commands

```bash
pnpm install
pnpm build            # dist/mayo.js (pnpm dev: watch)
pnpm mayo             # run it (node dist/mayo.js …); or `pnpm link --global` for `mayo`
pnpm check            # TypeScript
pnpm lint             # ESLint
pnpm test             # Vitest (turn end to end, TUI with ink-testing-library, units)
pnpm prettier         # format
```

Gotchas: the Bash tool mangles backslash escapes inside heredocs — write code with backslashes via Write/Edit. In TUI tests, wait a tick after a frame appears before typing (Ink swaps input listeners in an effect).
