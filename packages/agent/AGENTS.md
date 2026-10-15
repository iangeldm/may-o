# packages/agent (`@may-o/agent`)

The May-O agent engine, outside any face. Read `../../docs/REFERENCIAS.md` §5 for the why and `../../docs/TODO.md` (Parte 2, fase D) for what comes next.
Answer the user in Spanish; code comments and UI text are in Spanish too.

## Layout

One package, `@may-o/agent`, inside the May-O monorepo (root `AGENTS.md`). It ships TypeScript source; consumers compile it.

```
src/                 the engine (session loop, tools, permissions, memory, skills, jobs, evals)
src/protocol/        the contract with the faces (AgentEvent, toDataPart, clarify, UndoPreview, MAX_STEPS_RANGE, lintSkill); wire.ts is Node-only
src/platform/        one adapter per OS (windows, macos, linux + posix shared): shell, trash, processes, paths, sys_info details
src/commands.ts      classifyCommand + commandPrefix without Node (pages use it)
src/testing.ts       scriptedModel for the faces' tests
architecture.test.ts the rules below, checked on every file
```

It is a library, not an app: faces (desktop today; CLI/TUI `mayo`, server and Telegram gateway in fase D) import it. They are separate projects, not folders here.

Ships **TypeScript source** (`exports` → `src/*.ts`); each face compiles it. Entry points: `@may-o/agent` (Node), `@may-o/agent/protocol` (browser-safe), `@may-o/agent/protocol/wire` (`toWire`/`fromWire`, uses `Buffer`), `@may-o/agent/commands` (no Node), `@may-o/agent/testing`.

## Rules that are not negotiable

1. The engine imports no face (Next, React, Electron, Express, `server-only`). ESLint + `architecture.test.ts`.
2. Everything goes through `AgentHost` (`src/host.ts`: approve, ask, files, notify) and every change is an `AgentEvent` (`src/protocol`). Each face implements its host.
3. One tool = one folder or file with zod input, a `description`, a test. Tools return data, not prose.
4. Prompts live in `.md`, versioned and covered by evals.
5. Record and replay model answers to test without spending (`evals/recorder.ts`).
6. Platform-specific code behind `PlatformAdapter` (`src/platform/`, `currentPlatform()`); `process.platform` appears nowhere else (except `permissions/command-split.ts`, which imports nothing). `architecture.test.ts` checks it. Faces fill `AgentHost.platform` with `detectPlatform()`.
7. Secrets never reach a client; on a self-hosted server they are encrypted on disk.
8. `src/protocol` imports only `zod` and never the rest of the engine (it runs in the browser); `src/commands.ts` and the `command-*.ts` it uses import nothing.
9. On a shared server (`mayo serve`) a guest's host sets `jail`: `path-policy.ts` blocks every path outside it (written and real path), except the spill in `dataDir`.
10. `sh_*` run through `AgentHost.shell` (`tools/shell/backend.ts`: `localShell()` by default, or `dockerShell()` in `tools/shell/docker.ts`: one container per key, only `root` mounted as `/workspace`, non-root, `--cap-drop ALL`, `no-new-privileges`, read-only root + tmpfs, CPU/memory/pids limits, network `none` by default, each command in its own process group killed on timeout). Real-Docker tests only with `MAYO_TEST_DOCKER=1`.

## Engine

`session/loop.ts` `runAgent` = `streamText` + `prepareStep` (steer from the store, prune when the context fills, reminders at the end of the messages so the cached prefix stays, last step without tools, plan → code switch through `activeTools`) + guard `stopWhen` (`guards.ts`: doom loop asks, A-B-A-B cycles, repeated results shrink, budget warning, runaway text, 3 denials stop); `retry.ts` wraps the model (5 tries, `retry-after`, never on context overflow; `data-retry` event); `repair.ts` fixes tool-name case and routes bad calls to the `invalid` tool. `tools/registry.ts` builds every tool and wraps it (doom-loop approval, dedupe, `truncate.ts` spill to `<dataDir>/spill`, `external.ts` `<contenido_externo>` + taint (web/browser/connectors incl. the `tool_call` bridge, `fs_read` outside the project marks `externo: true`; after taint `OUTWARD` tools — inner name for `tool_call` — and `PERSISTENT` ones (`memory`, `skill_manage`, `job_manage`) ask; `RunAgentInput.tainted` from `partsTouchedExternal` keeps it across requests of a turn; tests in `evals/injection.test.ts`), deny without a person, connector bridge `tool_search/tool_describe/tool_call` past 40 connector tools); tools: `work-tools.ts` (`fs_*` incl. `fs_multi_edit`, `fs_read` images, tolerant `fs_edit` with opencode's replacers, read-before-edit `fs/read-tracker.ts`, unified diffs, project formatter after write/edit `fs/format.ts` (Biome/Prettier/Ruff/Black/gofmt by project signals, inside the chosen workspace; `AgentHost.format`, off with `jail` or Docker shell), `apply_patch` (`fs/patch.ts`, Codex format, all-or-nothing; GPT-5/Codex get it instead of `fs_edit`/`fs_multi_edit`/`fs_write`, see `usesApplyPatch` in `registry.ts`); `sh_*` with a credential-free env; `sys_*`), `plan-tools.ts` (`todo`, client-side `clarify`, client-side `plan_exit`: in Plan mode the route forces the `plan` profile with Manual permissions; `PlanCard` shows the plan with "Ejecutar en Automático / en Manual / Pedir cambios", saves the chosen mode and returns the choice, which `toModelOutput` turns into the build-switch reminder), `task-tool.ts` + `session/subagent.ts` (explorar/investigar/organizar, depth 1, 3 in parallel, background → steer queue), `memory-tools.ts` (`memory`, `session_search`, skills over account + official + personal + project merged by `mergeSkills` (project > personal > account > official): `load_skill` (body + file list, finds by name or slug), `read_skill_file` (one support file), `skill_search`, `skill_manage` (create/patch/remove + `write_file`/`remove_file`, returns `skill-lint` warnings)), `job-tools.ts`. `tools/github/gh.ts` (`github` read tool + `github_publish` with the person's `gh` CLI, never a token of ours; `publish` permission action always asks unless a rule allows it; `AgentHost.github`, on when `gh` is on PATH, never with `jail`). `snapshot/worktree.ts` (a git worktree per conversation: create from HEAD with branch `mayo/…` under `defaultWorktreeRoot()`, `worktreeChanges`, `applyWorktree` through a temp index + `git apply --check`, `removeWorktree` stops that folder's LSP servers with `stopLspIn` and retries the delete on Windows; `ThreadRow.worktree`). `lsp/` (own JSON-RPC client over stdio, `servers.ts` catalog: typescript-language-server (engine dependency) with the project's `typescript`, basedpyright/pyright/pylsp, gopls, rust-analyzer; `manager.ts` pool per server+root, idle close, `diagnoseFile` after every write in `work-tools.ts`, `queries.ts` for the `lsp` tool; `AgentHost.lsp`, off with `jail` or Docker shell; `tools/bins.ts` finds programs for the formatter and LSP). `custom/` (own agents and commands, one `.md` each in `<dataDir>/agents|commands/` and `<workspace>/.mayo/agents|commands/`, project wins and goes through `guardContext`): agents run as `task` subagents through `customProfile` (`runtime.profile.custom`; `model:` via `AgentHost.resolveModel`); commands expand in the faces with `expandCustomCommand` (`$ARGUMENTS`, `$1`…, `@file` inside the workspace, never sensitive; `agent:` asks to delegate with `task`; `RESERVED_COMMANDS` stay with the faces). `prompt/build.ts`: three levels, frozen per conversation in `threads.system_snapshot` (key: day, profile, tools, face prompts), texts in `prompt/text/*.md` (imported as strings: the `markdownAsText` plugin in `vitest.config.mts`; the desktop uses `scripts/md-loader.cjs` for Turbopack), project instructions (`instructions.ts`, injection scan `scan.ts`), memory snapshot. `profiles/` (codigo, asistente, estudio, plan + subagents; `select.ts`). `memory/` (`MEMORY.md`/`USER.md` with char budgets, `review.ts` every `AGENT_CONFIG.reviewEvery` turns), `skills/` (format v2, `docs/skills.md` of the desktop: a folder with `SKILL.md` + `references/`, `templates/`, `examples/`; `local-skills.ts` lists support files (never outside the folder, realpath), scans project skills, keeps `pinned` on patch, capped index `skillsIndexPrompt`; `curateSkillsDaily` runs from `/api/work/jobs`; `parse.ts`; 9 official skills as folders in `skills/official/<name>/`, imported file by file in `official.ts`; `local-skills.test.ts` lints them with `lintSkill` (`@may-o/agent/protocol`); `skills/hub/` = Skills Hub: `source.ts` (GitHub `owner/repo/path@ref` or https `SKILL.md`, text only, pinned commit, injectable `fetch`), `audit.ts` (agentskills.io format + `scanText` + script patterns → segura/precaución/peligrosa), `hub.ts` (prepare → install as a personal skill, never `peligrosa`, `precaución` only with `accept`; update archives the old one), `lock.ts` (`skills/.hub.json`: origin, commit, verdict, sha256 per file); hub skills are guarded like project ones on load and list `scripts/`/`assets/`), `session/compaction.ts` (prune → fixed-template summary with the aux model → handoff + todos + `[SKILL_PODADA]`), `jobs/` (cron / every / once, `[SILENT]`, pre-script, runner), `permissions/smart-review.ts` (Auto + `desktop.json` `smartReview`). Token saving: `session/cache.ts` marks Claude's prompt cache (Anthropic direct or `openrouter:anthropic/*`): the system prompt (covers tools) + the last 2 non-reminder messages, moved every step in `prepareStep` and in subagents (3 of Anthropic's 4 breakpoints); other providers cache the prefix on their own, so keep it stable. Subagents can use `desktop.json` `subagentModel` (`host.subagentModel`); Work steps per turn = `desktop.json` `maxSteps` (`maxStepsFor`, default 200, range `AGENT_CONFIG.maxStepsRange` = `MAX_STEPS_RANGE` from `@may-o/agent/protocol`). `reasoningOptions(provider, effort, modelId)` sends adaptive thinking + `effort` to Claude 4.6+ (`usesAdaptiveThinking`; `budgetTokens` is a 400 on Opus 4.7+/5.x) and the cost meter prices cache reads/writes. All limits in `AGENT_CONFIG` (`src/config.ts`; tool limits in `AGENT_CONFIG.tools`). Tests: `packages/*/src/**/*.test.ts` + `architecture.test.ts` (including `evals/loop.test.ts`, the real loop with `evals/scripted-model.ts`); `pnpm eval` runs `evals/run.eval.ts` (15 tasks; live with `MAYO_EVAL_TOKEN` + `MAYO_EVAL_MODEL`, recording to `evals/recordings/`, otherwise replay).

## Consumers

- `../../apps/desktop` and `../../apps/cli` depend on it with `workspace:*`: edits here are live in both (no copy step). Next compiles it (`transpilePackages`), vitest inlines it (`server.deps.inline`), the CLI bundles it into `dist/mayo.js`.
- After adding a dependency here, run `pnpm install` at the monorepo root.
- A change here runs the desktop and CLI jobs in CI too (`.github/workflows/ci.yml` at the root).

## Commands

```bash
pnpm install          # at the monorepo root
pnpm check            # TypeScript (tsc --noEmit)
pnpm lint             # ESLint
pnpm test             # Vitest (src + architecture)
pnpm eval             # evals: replay; live with MAYO_EVAL_TOKEN + MAYO_EVAL_MODEL (+ MAYO_API_URL, default production)
pnpm prettier         # format everything
```

Gotchas: the Bash tool mangles backslash escapes inside heredocs — write code with backslashes via Write/Edit.
