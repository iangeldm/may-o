# apps/mayo (`may-o-mayo`)

`mayo` rebuilt in Rust: the agent engine, the terminal UI and the tools in one native binary. It replaces `apps/cli` (TypeScript CLI) and `packages/agent` (TypeScript engine, also used by the desktop) and will be published on npm as `@may-o/cli` once it reaches full parity. Until then **both keep working and are not touched from here**. Read `docs/ARQUITECTURA.md` for the design and the audit of the TypeScript code, `docs/SEGURIDAD.md` for the security model and `docs/VALIDACION.md` for what has been verified and how.
Answer the user in Spanish; code comments and UI text are in Spanish too.

## Layout

A Cargo workspace (`Cargo.toml`, one `Cargo.lock`). The `package.json` only bridges `pnpm`/Turbo scripts to `cargo`.

```
crates/mayo-protocol   the contract between the engine and any face: Message/Part, ModelEvent,
                       AgentEvent, Command. serde only: no IO, no clock
crates/mayo-core       Home (<data>/mayo/v2 or MAYO_HOME), layered config.toml, secrets
                       (OS keyring; env vars win), redacted file log
crates/mayo-permissions what the agent may do without asking, pure: split.rs (PowerShell/bash →
                       simple commands), command.rs (ReadOnly/Normal/Dangerous), hardline.rs (never,
                       not even with permission), path.rs (resolve + classify, follows links, jail),
                       rules.rs (last match wins), gate.rs (Action → Allow/Ask/Deny, with
                       Decision.cause and Decision.rules), secrets.rs (secret detector,
                       fingerprints, SecretSet, streaming Redactor), net.rs (URL → NetTarget +
                       class without DNS, N0 NetDeny, destino by the vendored PSL in data/,
                       carga, N0–N6 rules over NetContext, allow_private). Ported from
                       packages/agent/src/permissions with its case tables as tests
crates/mayo-tools      what the agent can do: Tool/TypedTool (`plan` = validate + say what it
                       will do, touching nothing; `run` = do it), Registry, ToolContext (resolves
                       every path through mayo-permissions; owns the FileTracker and the Spill).
                       fs/ (fs_read, fs_write, fs_edit, fs_delete, fs_list, fs_find, fs_grep,
                       fs_info; track.rs = what the agent read, atomic.rs = temp + rename) and
                       shell/ (sh_run, sh_start, sh_output, sh_kill; process.rs spawns
                       PowerShell/cmd/bash with an allow-listed env and kills the process tree).
                       spill.rs: huge outputs go whole to <home>/data/spill. redact.rs: every
                       tool result is redacted and scanned on its way out
crates/mayo-providers  Provider trait + own SSE parser. One adapter per API: anthropic.rs,
                       openai.rs (Chat Completions: OpenAI, OpenRouter, Groq, DeepSeek, Mistral,
                       xAI and local servers), google.rs, remote.rs (a model through the May-O
                       account: POST /api/models/stream of apps/server, AI SDK v4 call options
                       out, NDJSON stream parts back). Each = `encode` (request → JSON) + a
                       `Decoder` (SSE/lines → ModelEvent), both pure. account.rs: May-O account
                       (device-code login, refresh, SessionStore). catalog.rs: PROVIDERS,
                       parse_model_id, resolve / resolve_with_account (local · own key ·
                       account). testing.rs: ScriptedProvider
crates/mayo-store      SQLite (bundled, WAL): threads + messages (with `stop_reason`, why each reply
                       ended: migration 3) + summaries, numbered migrations; security.rs: the
                       security state of each thread + its trace (migration 4, `docs/SEGURIDAD.md` §1.5)
crates/mayo-agent      the engine: one actor per session (engine.rs): model → tool calls → plan →
                       permission (decide; asks the face) → run → results → model, until no calls,
                       Cancel or a limit (steps, tool calls, time). A reply cut by
                       `max_output_tokens` continues on its own up to `max_continuations`
                       (`docs/TRUNCADO.md`); a tool call cut twice in a row ends the turn
                       `Truncated`, which is resumable. context.rs (pure: token
                       estimate, prune, summary split, verbatim requests, recall), tools.rs
                       (CallIds, LoopGuard, TurnLog, Outcome), recall.rs (ctx_recall: needs the
                       store, so it lives here), Collector, RetryPolicy, system prompt
                       (prompts/*.md, embedded)
crates/mayo-tui        ratatui: app.rs (state; keys and events → Effects, pure), view.rs
                       (state → screen), composer.rs, wrap.rs, theme.rs, lib.rs (event loop),
                       services.rs (`Services`: what the TUI asks outside the engine — May-O
                       login/logout and the model list — implemented by the binary in
                       tui_services.rs; results come back as `UiEvent`)
crates/mayo-bench      benchmarks (SPEC 70, docs/PERFORMANCE.md), a leaf: may use every crate,
                       none may depend on it. `measure` runs whole processes of either side
                       (Rust binary or `node apps/cli/dist/mayo.js`) against fake_model.rs (local
                       Chat Completions over SSE) in a sandbox.rs temp home; pty.rs (portable-pty +
                       vt100) waits for text on screen; repo.rs = seeded synthetic repo;
                       internals.rs + benches/ (criterion) + instructions.rs (valgrind, Linux);
                       panel.rs rewrites the PERFORMANCE.md block; compare.rs judges a branch
                       against `main` with thresholds.toml
crates/mayo            the binary: clap, Context (config + secrets + store), -p (headless.rs),
                       doctor, providers, models, sessions, login/logout/whoami (account.rs:
                       session in the keyring as `account:session`; `api_url`/`web_url` only from
                       the person's config or MAYO_API_URL/MAYO_WEB_URL)
```

`<home>` = `MAYO_HOME` or `%APPDATA%\mayo\v2` · `~/Library/Application Support/mayo/v2` · `$XDG_DATA_HOME/mayo/v2`. It is `v2` on purpose: the TypeScript `mayo` owns `<data>/mayo` and its data is never read or written.

## Rules

1. **Boundaries.** `mayo-protocol` depends on no other crate of ours. `mayo-tui` depends only on `mayo-protocol` and `mayo-core`: never on providers, store or the engine; it talks to the engine through the two channels (`Command` in, `AgentEvent` out). `mayo-agent` knows no face. `mayo-tools` depends only on `mayo-protocol` and `mayo-permissions`: a tool says which action it needs, it never decides. Only the `mayo` binary wires everything (`crates/mayo/tests/architecture.rs` enforces this).
2. **Everything is an event.** The engine changes nothing a face can see without emitting an `AgentEvent`. A face never reads the store.
3. **Secrets** live in the keyring or env vars, never in `config.toml`, logs, error messages or `Debug` output (providers implement `Debug` by hand). A project's `.mayo/config.toml` may set only `PROJECT_KEYS` (`config.rs`): never a provider URL (it would receive the person's key).
4. **Pure halves.** Provider `encode`/`Decoder`, `App::on_terminal`/`on_agent` and `view::draw` take no network, clock or filesystem: they are tested directly (recorded SSE text, `TestBackend` + `insta` snapshots).
5. **No `unsafe`** (`unsafe_code = "forbid"`), no `unwrap()` outside tests, no `println!` outside the `mayo` binary. `cargo clippy -- -D warnings` must pass.
6. **Dependencies:** versions live in `[workspace.dependencies]`. Nothing published less than 2 weeks ago (monorepo rule): pin direct ones with `=` when the latest is newer than that, and after any `cargo add`/`cargo update` run `node scripts/check-age.mjs --fix` (checks every package of `Cargo.lock` against crates.io and downgrades the too-new ones).
7. **Never claim what was not run.** A feature is done when its test passes and it was exercised for real; what cannot be verified on this machine (macOS, Linux, a provider without a key) is written down as unverified.
8. **Permissions fail closed.** In `mayo-permissions`, a pattern that detects danger counts as matched if the regex engine gives up (`re::detects`); one that grants something counts as not matched (`re::grants`). Never weaken a case table to make a test pass.
9. **Nothing runs ungated.** The engine executes a tool only after `decide` on its `Plan`. A tool's `plan` must describe everything `run` will touch (every path through `ToolContext::resolve`); `run` must honour `ToolIo::cancel`. Every tool call gets a result message, even when denied or cancelled (providers reject a call without one). `mode` and `permissions` are read from the person's config only, never from a project's.
10. **Files are never overwritten blind.** A tool that changes or deletes an existing file goes through `ToolContext::files` (`require_fresh` / `require_seen`) and writes with `fs::atomic::write_atomic`. Never `std::fs::write` over a file the model named.
11. **Compaction never loses the conversation.** `mayo-store` messages are never deleted or rewritten: a summary only replaces what is *sent to the model* (`summaries` table, `Engine::history`). What the person asked is kept verbatim (`context::verbatim_requests`), not left to the summarizer. A failed summary falls back to `context::fallback_summary`; it never fails the turn.
12. **Every tool result declares its provenance** (`docs/SEGURIDAD.md` §1.1, §1.4). A tool whose output was written by someone other than the person (a web page, a downloaded file, anything outside the workspace, MCP) returns `ToolOutput::external(source)`; one that read a sensitive path returns `.sensitive()`. Whatever goes to the spill keeps those marks (`Spill::fit_marked`), and reading a spill file returns them (`ToolContext::read_marks`). The engine turns them into `ExternalMark`/`SensitiveMark` on the stored result and raises `tainted`/`exposed` in the same transaction (`Store::append_with_security`); only the person lowers them (`/confiar`, `/exposicion`, never from `-p`). External content reaches the model only wrapped by `context::delimit`.
13. **No secret reaches the model** (`docs/SEGURIDAD.md` §1.7). A child process the model chose never inherits `mayo`'s environment: `process::child_env` = the platform base (exact names, no prefixes) + `[shell] pass_env` (person's config only; `*`, `?`, `=` and prefixes are rejected at load) + the fixed vars. Each pipe has its own `secrets::Redactor` **before** `Capture`; every other result goes through `redact::finish` (the `impl Tool` for `TypedTool` calls it; a tool implementing `Tool` by hand must call it too) and the spill redacts before writing. A result where something was hidden, a local result where `secrets::find_secrets` finds something, or a command that `reads_secrets` (env dumps, keyring readers) is `.sensitive()`. `<home>` is hardline by its real path **and** the path as written (`DataHome` + `with_alias`, also with `MAYO_HOME`; macOS `/var` is `/private/var`, Windows may use 8.3 names), and every hardline check looks at both `ResolvedPath.path` and `ResolvedPath.real`; only its `data/spill` is readable. Names of secrets may be shown; values never (`Debug` by hand).

14. **No request leaves without `decide`** (`docs/SEGURIDAD.md` §1.2, §1.6). A tool that talks to the network plans `Action::Network { target: net::target(url, via, method) }` (an `Err` is N0 and is denied before anything else); `decide` evaluates N0 → the person's "no" rules → `NeedsConfig` → N1/N2/N5/N6/D4 → N3/N4, and `mode` only reaches the base table (automating is not authorizing). The engine builds the `NetContext` (counters from `thread_egress`, known URLs only from the person's messages and external results, fingerprints) and writes the `thread_egress` + `thread_hosts` row **before** running the tool; if that write fails, nothing leaves. No DNS, socket or prefetch for a host that did not pass `decide`. Budgets only grow: nothing lowers them (`/confiar` neither); they start at 0 only in a new conversation. «Sí, siempre» for a request is offered only for N2 (IP literal or `localhost`) or N5 without `tainted`; never for N3, N4, N6 or public `http://`. `[network] allow_private` comes only from the person's config and is validated at startup. The PSL is vendored unmodified (`crates/mayo-permissions/data/`, MPL-2.0, `THIRD_PARTY_NOTICES.md`) and only updated with `scripts/update-psl.mjs`. Commands that fetch from the network (`command::fetches_network`: `curl`, `iwr`, `git pull`…) return `External` output.

15. **A hot path brings its benchmark** (SPEC 70). A change that adds or reshapes something the person waits on (startup, key → frame, a tool, context handling, the store) adds or updates its metric in `crates/mayo-bench` (process metric in `metrics.rs` or internal in `internals.rs`) and its line in `thresholds.toml`. The `mayo-bench` CI job compares every PR against `main`; a wanted regression gets the `bench:aceptado` label and its reason in the `Decisiones` of the spec that causes it. Benchmarks never touch the network beyond `127.0.0.1` nor the person's real `<data>/mayo` or `<home>` (`Sandbox`).

## Tests

`cargo test --workspace`. Tool tests run for real in a temp dir (`fs::testing::Sandbox`), including PowerShell/cmd/bash: a tool is not done until its test executed it. A test that edits a file must read it first (`Sandbox::known` writes a file the agent already "read"). Real providers: `cargo test -p mayo-providers --test live -- --ignored --nocapture` (needs keys or `MAYO_LIVE_OPENAI_BASE_URL` + `MAYO_LIVE_OPENAI_MODEL`; skips what is not configured). Network rules are tested without any socket: `mayo_tools::testing::FakeNet` plans a real `Action::Network` and only records what "left"; engine tests check it never records a request without its `decide` and its `thread_egress` row. Engine tests use `ScriptedProvider` (`Script::tool_calls`) and `Store::in_memory()`, with the builtin tools on a temp dir (`start_tools`); retries run with paused time (`start_paused`). HTTP tests (`crates/mayo-providers/tests/http.rs`) use a local `wiremock` server. End-to-end behavior (`crates/mayo/tests/behavior.rs`) runs the real binary against a reactive fake model (`tests/common`, `think`/`Seen`) that only answers from what it was sent: a lost result or a lossy compaction makes it fail. A real model end to end: `MAYO_LIVE_AGENT_MODEL=… cargo test -p mayo --test live_agent -- --ignored` (`docs/VALIDACION.md`). TUI snapshots live in `crates/mayo-tui/src/snapshots/`; after an intended visual change run `INSTA_UPDATE=always cargo test -p mayo-tui` and review the diff.

## Commands

```bash
cargo run --bin mayo            # the TUI (cargo run --bin mayo -- -p "hola" for headless)
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all
cargo build --release           # target/release/mayo
node scripts/update-psl.mjs --commit <sha>   # vendor another PSL (≥ 14 days old)
cargo build --release -p mayo -p mayo-bench
target/release/mayo-bench measure --side rust [--metric p_hello,…]   # JSON in target/mayo-bench/
target/release/mayo-bench measure --side ts      # needs apps/cli/dist (pnpm --filter @may-o/cli build)
target/release/mayo-bench compare <main-release-dir> <branch-release-dir> [--instructions]
target/release/mayo-bench repo <empty-dir>       # the synthetic repo and its tree hash
cargo bench -p mayo-bench                        # internals with criterion (~7 min)
pnpm --filter may-o-mayo bench:panel             # both sides, rewrites the docs/PERFORMANCE.md panel
pnpm check | lint | test | prettier:check | build   # the same through the bridge (Turbo)
```

Windows needs the MSVC toolchain (rustup `stable-x86_64-pc-windows-msvc` + Visual Studio Build Tools with the C++ workload).

Gotchas: the engine runs every tool in its own task and re-plans right before running (a plan must be deterministic for the same input and disk state). `ScriptedProvider` reports 10 input tokens: `Calibration` ignores measurements that far from the estimate. In tests call `Tool::plan(&X, …)` (plain `X.plan(…)` is ambiguous between `Tool` and `TypedTool`). PowerShell takes over a second to start: give shell tests generous timeouts. The Bash tool mangles backslash escapes inside heredocs — write code via Write/Edit. `mayo -p` waits 3 s for the first byte of a piped stdin and then goes on without it (a parent that never closes stdin must not hang it). `mayo -p` exit codes: 0 completed, 1 failed, 2 a limit (steps, tool calls, time **or a truncated reply**), 3 stalled, **4 completed but something a person could have approved was denied** (only replaces a 0), 130 cancelled; with `--json` the last stdout line is `exit` (`docs/SEGURIDAD.md` §1.8), also for failures before the engine starts (`headless::startup_failed`). Engine notes that ask to continue a cut reply start with `CONTINUATION_TAG` (`mayo-protocol`): the TUI hides them and joins the reply to the previous one.
