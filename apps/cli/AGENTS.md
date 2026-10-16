# apps/cli (`@may-o/cli`)

`mayo`: the May-O agent in the terminal. One command for every face: the TUI (Ink), `mayo -p` without UI, `mayo serve` (HTTP + SSE API, many people per server) and `mayo gateway` (Telegram). Read `../../docs/TODO.md` (Parte 2, fase D) for what comes next.
Answer the user in Spanish; code comments and UI text are in Spanish too.

## Layout

```
src/main.tsx        args (node:util parseArgs) → TUI (local or --server), -p, setup (TUI on /providers),
                    login (browser device code), logout, doctor [--fix], connect, logs, backup, service…
src/backend.ts      where the TUI works: localBackend (this machine: runTurn + session.ts) or
                    remoteBackend (a `mayo serve`: /v1/threads, SSE read with readUIMessageStream;
                    after answering, the stream continues the last message). Token in the keyring
                    (`server:<url>`), servers in config.servers.
src/turn.ts         one agent turn: same steps as the desktop's app/api/work/route.ts, no HTTP
                    (save question, profile, prepareHistory, shadow-git snapshot, runAgent →
                    createUIMessageStream → readUIMessageStream). Pauses on approvals and on
                    clarify/plan_exit; answerApproval / answerTool / answerPlan + runTurn() continue.
src/session.ts      threads in the engine's SQLite (<home>/data/mayo.db): one project per folder,
                    `-c` = last thread there; "Sí, siempre" rules (store meta permissionRules)
src/host.ts         the AgentHost (surface "tui"; interactive=false for -p)
src/models.ts       model per turn: local (OpenAI-compatible) · own key · May-O account (wire stream)
src/catalog.ts      /models list: account (GET /api/models) + own keys (copy of the server's
                    provider-models, 1 h cache in data/models-cache.json) + local; favorites/recent
src/connections.ts  /providers: state of each provider, connect (key tested before saving) / local URL / remove
src/providers.ts    provider catalog (same ids as the desktop)
src/secrets.ts      keys + session in the OS keyring (@napi-rs/keyring); env vars win
src/account.ts      sign in: browser (startBrowserLogin: /api/auth/device + poll; the web's /cli page
                    approves with a NEW session) or email/password; refresh, api()
src/config.ts       <home>/config.json (model, mode, local base URLs; never secrets), mayoHome()
src/headless.ts     mayo -p: stdout text, tool lines on stderr, --json, stdin pipe
src/acp/            mayo acp (Agent Client Protocol for Zed/JetBrains, @agentclientprotocol/sdk over
                    stdio; stdout is protocol only): agent.ts (session = CLI thread of that cwd:
                    new/load (replays history)/list/set_mode/prompt/cancel; prompt = runTurn, then
                    pending approvals → session/request_permission (yes / always for normal
                    commands / no), clarify questions and plan_exit as permission options, runTurn
                    again; commands announced once per session), updates.ts (UpdateTracker: UI
                    message snapshots → text/thought chunks, tool_call + tool_call_update with
                    kind/locations/diff, data-todo → plan). Test: SDK client connected in memory.
src/skills.ts       mayo skills (browse/install/update/remove): the engine's Skills Hub with a
                    terminal confirmation for «precaución» (--yes); GITHUB_TOKEN/GH_TOKEN if set
src/import.ts       mayo import (Claude Code, Codex, OpenCode sessions; pasted memory; their global
                    instructions) over the engine's import/
src/insights.ts     mayo insights [days] (and /insights in the TUI): the engine's computeInsights
src/profiles.ts     mayo profiles (list/create --from/remove → archive); `--profile`/`MAYO_PROFILE`
                    makes mayoHome() = <base>/profiles/<name> (config, data, AGENTS.md per profile;
                    keyring keys and account are shared)
src/doctor.ts       checks (Node+SQLite, data dir, keyring, model, account, server, shell, git, trash)
src/commands.ts     one registry for /, ctrl+p and /help (category, busy: run|block, engine), skills and
                    custom commands (extraCommands), agents; mentions.ts @files, @folders/, @diff,
                    @staged (inside the folder, never sensitive); shell.ts `!cmd`; history.ts;
                    fuzzy.ts; tool-text.ts one-line tool text + diffs
src/admin.ts        AdminClient (local files or /v1/admin/*): status, people, channels, logs, doctor
src/logs.ts         <home>/logs/{serve,gateway}.log (redacted, 5 MB rotation); ops.ts: connect,
                    servers, logs, backup/restore (VACUUM INTO), service (schtasks/systemd/launchd),
                    supervise (restart with backoff; exit 78 = bad config, no restart)
src/tui/            Ink components only, full screen (alternateScreen): app (state, keys, dialogs),
                    chrome (brand, header, meta row + session metrics, sidebar (off by default,
                    /sidebar or ctrl+b), footer; own look, the web's
                    chat: rounded composer, user bubbles; direct ctrl+letter keys, no leader;
                    ctrl+m/i/h/j are Enter/Tab/Backspace/LF unless kitty keyboard), transcript (own scroll:
                    overflow hidden + measured offset, last 60 items), message-view, markdown
                    (marked lexer → Ink), prompts (approval/clarify/plan in place of the composer),
                    composer/ (buffer.ts pure editor, autocomplete.ts, composer.tsx), ui/ (Select
                    with fuzzy search and groups, TextField, Dialog, Toasts), dialogs/ (models,
                    providers, login, lists: palette/sessions/agents/skills/text, server), theme.ts
                    (THEMES: May-O default (black, greys, orb blue #5b7ff5), Tokyo Night, One Dark,
                    Dracula, Catppuccin, Gruvbox, Nord, GitHub Dark, Solarized Dark, light; /theme
                    previews live), mouse.ts (SGR wheel: strips the reports from stdin before Ink
                    reads them; useMouseCapture once in App, useWheel per consumer; Shift+drag
                    selects text), metrics.ts (session in/out tokens, context, cost, tok/s)
src/server/         mayo serve: users.ts (people + sha256 of their token, per-person folders),
                    vault.ts (AES-256-GCM provider keys; master key MAYO_SERVER_KEY or
                    <home>/server/master.key), space.ts (per person: SQLite, settings, models from
                    their own keys only, limits), api.ts (routes, auth, rate limits, SSE = AI SDK UI
                    message stream), serve.ts (listen)
src/gateway/        mayo gateway: telegram.ts (Bot API with fetch, long polling), links.ts
                    (<home>/server/gateway.db: pairing codes, Telegram ↔ person links, fails),
                    gateway.ts (chat ↔ runTurn, buttons, commands, jobs), voice.ts (Whisper with
                    the person's Groq/OpenAI key), run.ts (bot token sealed with the master key)
```

### `mayo serve` (public, self-hosted, many people)

Anyone can run their own server; on each server many people work separately. `mayo users add <name> [--admin]` prints a token once (the first person is the owner). Each person: `<home>/server/users/<id>/{files,data,keys.json,settings.json}`.

- **Owner (`admin`)**: no jail, shell on, may use the machine's env/keyring keys and local models, folders anywhere.
- **Guest (`user`)**: `AgentHost.jail` = their `files/` (engine blocks every path outside it, symlinks too, except their spill), never `sys_*`/`job_manage`; `sh_*` only through the Docker sandbox (`server/sandbox.ts`: `dockerShell` of the engine, one container per guest with only their `files/` as `/workspace`, no network by default; config `serve.sandbox`, `MAYO_SANDBOX=off`; probed by `prepareSandbox()` in `serve`/`gateway`, never in tests; without Docker they have no shell and `doctor` says so; `MAYO_TEST_DOCKER=1` runs the real-Docker test), only their own keys (never the owner's env/keyring, never the owner's May-O account), local models only if `serve.shareLocalModels`.
- A turn is `startTurn` → `pipeUIMessageStreamToResponse` (the desktop's format). Approvals/questions stay in the message parts; the client answers with `POST /v1/threads/:id/messages { approvals, answers }`. If the client disconnects the turn keeps going and is saved. One turn per thread, 3 per person, 120 requests/min per person, 20 failed tokens/min per IP, 1 MB bodies.
- Binds 127.0.0.1:4747 by default; on a network only behind HTTPS (`docs/VPS.md`).

### `mayo gateway` (Telegram)

One bot per server (`echo TOKEN | mayo gateway token`, or `TELEGRAM_BOT_TOKEN`; `TELEGRAM_API_URL` for a self-hosted Bot API). Each person asks for a code (`POST /v1/telegram/pair` → `code` + `t.me/<bot>?start=CODE` for a QR) and sends `/start CODE`: like Hermes' pairing but requested by the person, not approved by the owner. 8 chars, 1 h, 3 pending, 5 fails = 1 h block. Private chats only. Per chat: one turn; text while running = steer; approvals/clarify/plan as inline buttons (in-memory keys; `/status` re-sends them after a restart); voice notes → Whisper; photos/files → `<files>/telegram/`. Commands `/new /model /mode /undo /stop /sethome /status /unlink /help`; others go to the engine. Jobs: every 60 s for owners only (guests have no `job_manage`), delivered to the `/sethome` chat. `serve` and `gateway` can be separate processes: they share `gateway.db` (WAL).

### Docker (`Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`, guide `docs/VPS.md`)

The build context is the monorepo root (`docker build -f apps/cli/Dockerfile .`; compose sets `context: ../..` and `name: may-o-cli` so volumes keep their names); `pnpm deploy --legacy` installs only the CLI closure from the root lockfile (dev for the build, `--prod` for `/app`). Image: `node:22-bookworm-slim` + bash, git, procps, tini; user `node`; `MAYO_HOME=/data` (volume), `HOME=/data/home`, `MAYO_NO_KEYRING=1`; healthcheck on `/v1/health`. Compose: `mayo` (127.0.0.1:4747 only, read-only root, `cap_drop: ALL`), profile `https` = Caddy (`MAYO_DOMAIN`), profile `telegram` = `gateway`. Behind a proxy set `MAYO_TRUST_PROXY=1` (or `serve.trustProxy`): the failed-token limit then uses the last `X-Forwarded-For` entry. CI job `docker` builds the image and smoke-tests it.

`<home>` = `MAYO_HOME` or `%APPDATA%\mayo` · `~/Library/Application Support/mayo` · `$XDG_DATA_HOME/mayo`.

## Rules

1. The engine does the work; this repo only drives it. Anything a second face (serve, D5 gateway) needs goes in `turn.ts`/`session.ts`/`host.ts`, not in `tui/` or `server/`.
2. `src/tui/` only draws: no model SDKs (ESLint), no store writes except through `session.ts`/`turn.ts`.
3. Secrets only in the keyring, env vars or the server vault (encrypted), never in `config.json`, responses or logs. A guest never reaches the owner's keys or account (`ModelSources`).
4. Full screen: the transcript draws only what fits (no `<Static>`). Handlers read
   the latest buffer through a ref (several keys can arrive before a render).
   Colors only from `tui/theme.ts`.
5. Tests use `scriptedModel` from `@may-o/agent/testing`, `MAYO_HOME` in a temp dir and `MAYO_NO_KEYRING=1` (vitest.config.mts).

## Engine

`@may-o/agent` is `workspace:*` (`packages/agent`, TypeScript source): edits there are live, no copy step. `scripts/build.mjs` bundles the engine (TS + `.md` as text) into `dist/mayo.js`; every other dependency stays external. CI is the monorepo's `.github/workflows/ci.yml` (jobs `quality`, `windows`, `cli-docker`).

## Commands

```bash
pnpm install           # at the monorepo root
pnpm build            # dist/mayo.js (pnpm dev: watch)
pnpm mayo             # run it (node dist/mayo.js …); or `pnpm link --global` for `mayo`
pnpm check            # TypeScript
pnpm lint             # ESLint
pnpm test             # Vitest (turn end to end, TUI with ink-testing-library, units)
pnpm prettier         # format
```

Gotchas: the Bash tool mangles backslash escapes inside heredocs — write code with backslashes via Write/Edit. In TUI tests, wait a tick after a frame appears before typing (Ink swaps input listeners in an effect).
