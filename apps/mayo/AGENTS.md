# apps/mayo (`may-o-mayo`)

`mayo` rebuilt in Rust: the agent engine, the terminal UI and the tools in one native binary. It will replace `apps/cli` (TypeScript CLI) and `packages/agent` (TypeScript engine, also used by the desktop). Until it reaches parity, **both keep working and are not touched from here**. Read `docs/ARQUITECTURA.md` for the design, the audit of the TypeScript code and the roadmap.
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
                       rules.rs (last match wins), gate.rs (Action → Allow/Ask/Deny). Ported from
                       packages/agent/src/permissions with its case tables as tests
crates/mayo-providers  Provider trait + own SSE parser. One adapter per API: anthropic.rs,
                       openai.rs (Chat Completions: OpenAI, OpenRouter, Groq, DeepSeek, Mistral,
                       xAI and local servers), google.rs. Each = `encode` (request → JSON) + a
                       `Decoder` (SSE → ModelEvent), both pure. catalog.rs: PROVIDERS,
                       parse_model_id, resolve. testing.rs: ScriptedProvider
crates/mayo-store      SQLite (bundled, WAL): threads + messages, numbered migrations
crates/mayo-agent      the engine: one actor per session (engine.rs), Collector, RetryPolicy,
                       system prompt (prompts/*.md, embedded)
crates/mayo-tui        ratatui: app.rs (state; keys and events → Effects, pure), view.rs
                       (state → screen), composer.rs, wrap.rs, theme.rs, lib.rs (event loop)
crates/mayo            the binary: clap, Context (config + secrets + store), -p (headless.rs),
                       doctor, providers, models, sessions
```

Still to come (see the roadmap): `mayo-tools`, `mayo-computer`, `mayo-server`.

`<home>` = `MAYO_HOME` or `%APPDATA%\mayo\v2` · `~/Library/Application Support/mayo/v2` · `$XDG_DATA_HOME/mayo/v2`. It is `v2` on purpose: the TypeScript `mayo` owns `<data>/mayo` and its data is never read or written.

## Rules

1. **Boundaries.** `mayo-protocol` depends on no other crate of ours. `mayo-tui` depends only on `mayo-protocol` and `mayo-core`: never on providers, store or the engine; it talks to the engine through the two channels (`Command` in, `AgentEvent` out). `mayo-agent` knows no face. Only the `mayo` binary wires everything.
2. **Everything is an event.** The engine changes nothing a face can see without emitting an `AgentEvent`. A face never reads the store.
3. **Secrets** live in the keyring or env vars, never in `config.toml`, logs, error messages or `Debug` output (providers implement `Debug` by hand). A project's `.mayo/config.toml` may set only `PROJECT_KEYS` (`config.rs`): never a provider URL (it would receive the person's key).
4. **Pure halves.** Provider `encode`/`Decoder`, `App::on_terminal`/`on_agent` and `view::draw` take no network, clock or filesystem: they are tested directly (recorded SSE text, `TestBackend` + `insta` snapshots).
5. **No `unsafe`** (`unsafe_code = "forbid"`), no `unwrap()` outside tests, no `println!` outside the `mayo` binary. `cargo clippy -- -D warnings` must pass.
6. **Dependencies:** versions live in `[workspace.dependencies]`. Nothing published less than 2 weeks ago (monorepo rule): pin direct ones with `=` when the latest is newer than that, and after any `cargo add`/`cargo update` run `node scripts/check-age.mjs --fix` (checks every package of `Cargo.lock` against crates.io and downgrades the too-new ones).
7. **Never claim what was not run.** A feature is done when its test passes and it was exercised for real; what cannot be verified on this machine (macOS, Linux, a provider without a key) is written down as unverified.
8. **Permissions fail closed.** In `mayo-permissions`, a pattern that detects danger counts as matched if the regex engine gives up (`re::detects`); one that grants something counts as not matched (`re::grants`). Never weaken a case table to make a test pass.

## Tests

`cargo test --workspace`. Engine tests use `ScriptedProvider` and `Store::in_memory()`; retries run with paused time (`start_paused`). HTTP tests (`crates/mayo-providers/tests/http.rs`) use a local `wiremock` server. TUI snapshots live in `crates/mayo-tui/src/snapshots/`; after an intended visual change run `INSTA_UPDATE=always cargo test -p mayo-tui` and review the diff.

## Commands

```bash
cargo run --bin mayo            # the TUI (cargo run --bin mayo -- -p "hola" for headless)
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --all
cargo build --release           # target/release/mayo
pnpm check | lint | test | prettier:check | build   # the same through the bridge (Turbo)
```

Windows needs the MSVC toolchain (rustup `stable-x86_64-pc-windows-msvc` + Visual Studio Build Tools with the C++ workload).

Gotchas: the Bash tool mangles backslash escapes inside heredocs — write code via Write/Edit. `mayo -p` waits 3 s for the first byte of a piped stdin and then goes on without it (a parent that never closes stdin must not hang it).
