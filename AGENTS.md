# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Codex…) when working with code in this repository.

## Project

May-O: a personal AI assistant in the spirit of Jarvis / FRIDAY — web chat and voice — that aggregates **free AI models**. Early stage (`v0.x`): chat with free OpenRouter models plus the user's own keys (OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral, xAI, local servers), Supabase accounts, saved conversations, the model battle, projects (instructions, searchable documents, memory), skills with `/` commands, tools (built-in + MCP connections with approval for writes, OAuth connector catalog) and Extensiones (skills + MCP servers as declarative manifests, with community publishing and admin review). Roadmap in `README.md`. User-facing content and docs are in Spanish (`es-CO`).

## Commands

Package manager is **pnpm** (Node >= 20.9, required by Next 16).

```bash
pnpm dev              # dev server at http://localhost:3000
pnpm build            # production build (also runs type-checking)
pnpm check            # TypeScript (tsc --noEmit)
pnpm lint             # ESLint (flat config, includes the import rule)
pnpm test             # Vitest
pnpm prettier         # format everything
pnpm prettier:check   # CI format check
```

Tests use **Vitest** (`vitest.config.mts`): `*.test.ts` next to the pure logic they test, in Node; `server-only` is aliased to an empty module (`src/libs/testing/server-only.ts`). `src/libs/architecture.test.ts` enforces the import rule (also through relative paths) and the battle isolation (battle may only use `shell`). Components are not tested yet.

CI (`.github/workflows/ci.yml`) runs on `master`: `check`, `lint`, `test`, `prettier:check`, then `build` with `NEXT_PUBLIC_SITE_URL` and placeholder Supabase env vars — keep CI and `package.json` scripts in sync. `.agents`, `.claude` and `.impeccable` are excluded from Prettier; `.impeccable` is gitignored.

## Architecture

User guide: `docs/arquitectura.md`.

```
app/                                         routes (App Router lives at the root, not src/app)
src/components libs hooks config types       BASE: shared by several features, never imports a feature
src/features/<name>/                         FEATURES: shell, chat, user, voice, landing, battle-ai, projects, skills, tools, plugins
```

Imports use the `@/*` → `./src/*` alias.

**Import rule.** A feature uses another only through its door: `@/features/x` (`index.ts`, browser), `@/features/x/server` (`server.ts`, `import "server-only"`) or `@/features/x/actions/<action>`. Everything else inside a feature is private. The base never imports features. Enforced by `no-restricted-imports` in `eslint.config.mjs` and by `architecture.test.ts`.

**Inside a feature:**

- `actions/`: **server actions, one function per file**, named after it (`rename-chat.ts` → `renameChat`). Same steps in every file: `"use server"` → read + validate input → `getSession()` (`src/libs/supabase/session.ts`: `{ supabase, user }`, `NO_SESSION`, `SAVE_ERROR`) + `if (!user)` → query only the user's rows (RLS also enforces it) → `revalidatePath` when something changed → return data (reads: `[]`/`null` without a session) or `ActionResult { error?, warning?, message?, info?, fields?, redirect? }` in Spanish (`fields` = what was typed, never passwords). Actions never take a user id. Forms use `useActionState(action, {})` + `SubmitButton` + `FormMessage`; anything off-template carries one comment saying why.
- `libs/`: logic without React. Server-only files start with `import "server-only"`; client components never import them.
- `hooks/`: React behaviour. `components/`: visible pieces grouped by area. `sections/`: screens that hold state and join components.
- `types.ts`, `index.ts`, `server.ts`. Shared types (`ActionResult`, `Profile`) live in `src/types/`.
- A small piece used by a single file lives inside that file (private function or component).

**Pages.** A private `app/(chat)/**/page.tsx` calls `loadShell()` (`@/features/shell/server`: profile, chats and sidebar projects; `null` → `redirect(SITE.routes.signIn)`), loads its own data and renders its screen with `shell={shell}`. Each screen wraps itself in `<AppShell data={shell}>{(frame) => …}</AppShell>` (`shell/sections/app-shell.tsx`: sidebar, user menu, settings dialog, model list; `frame` = `Shell` with `models`, `failedProviders`, `modelsLoading`, `openSidebar`, `openSettings(tab, scope?)`, `projects`, `chats`, `chatActions`, `moveToTop`…). A piece that needs several of those receives `frame` whole. Root `proxy.ts` (Next 16 middleware) refreshes the session and redirects anonymous `/chat*` to `/signin`.

**Route handlers** (`app/api`), only what can't be an action, each with numbered `// 1.` steps: `POST /api/chat` (streaming chat: credentials → create/save → history → `buildAssistantContext` → `streamText` → save answer + usage + project memory), `POST /api/battle` (one model's battle answer, server-measured metrics, `maxRetries: 0`), `POST /api/speech` (cloud TTS mp3), `POST /api/title` (a new chat's name, written by the same model after its first answer and streamed as plain text: `libs/stream-title.ts` shows it in the sidebar through `frame.showChatTitle`, the route saves it with `renameChat`; if it fails the chat keeps `buildTitle`), `GET /api/mcp/oauth/callback` (MCP OAuth return).

### Features

- **shell**: the frame around every private page. `AppShell` (`sections/app-shell.tsx`), the sidebar with the projects tree and drag-and-drop (`components/`: `chat-sidebar`, `sidebar-*`, `chat-menu`, `project-menu`, `move-chat-dialog`; actions grouped as `chatActions: ChatActions` (rename, remove, move, pin, archive) and `projectActions: ProjectActions`; a "Fijadas" section for pinned chats; `search-dialog.tsx` with `use-chat-search` (chat action `search-chats` → RPC `search_chats`) and `shortcuts-dialog.tsx`), `hooks/` (`use-chat-list`, `use-project-list`, `use-models`, `use-chat-drag`, `use-expanded-projects`), server `loadShell` (`libs/load-shell.ts`), types `ShellData`, `ChatSummary`, `ChatProject`. The chat actions it calls (rename, delete, move, get-chats, get-project-list, get-models) stay in chat and are imported through `@/features/chat/actions/<action>`.
- **chat**: `/chat` and `/chat/[id]` (`Chat`), the conversation (`sections/conversation.tsx` receives `frame` + `hooks/use-conversation.ts`: send or queue, send from a call, regenerate (optionally with another model, `regenerate-menu.tsx`), edit a sent message (`sendMessage({ messageId })` + body `edit`: `/api/chat` calls `rewindChat`, which deletes from that message on and returns its stored attachments), stop, approvals, URL after the first answer; regenerating keeps the previous answers in `metadata.versions` (`deleteLastAnswer` returns them, the route adds them to the new answer, `showVersion` + the "‹ 1/2 ›" pager in `assistant-message.tsx`)), the composer (`components/composer/chat-form.tsx`: Prompt Input, `/` command menu, attachments, `VoiceControls`; the chosen model travels as one `choice: ModelChoice` (models, model, effort and their setters); the reasoning effort lives inside `models/model-picker.tsx`; `composer-tools.tsx` is the "+" menu with skills (pick → `/command`), connections (switches through `toggleConnection`) and links that open the settings dialog; `PermissionPicker` (also in `composer-tools.tsx`, passed as `permission={{ mode, onChange }}`) sets the chat's `permissionMode` (`manual | auto`, column `chats.permission_mode`, action `set-permission-mode`; `/api/chat` reads it from the saved chat, or from the body for a new one, and `buildAssistantContext({ autoApprove })` drops every `needsApproval`), messages (`assistant-message.tsx`; `thinking-trail.tsx` groups consecutive reasoning, tool calls and the question's files into one foldable trail with `messageBlocks`, using the rebuilt `ai-elements/chain-of-thought.tsx` and tools' `describeToolCall` / `ToolStep`; `ToolCall` is only the approval card; `message-actions.tsx`: the hover row with copy / read aloud / regenerate and the short date from `metadata.createdAt` (set on send and on the answer start, and from `created_at` when loading); `user-message.tsx` shows sent documents as cards with a download dialog; code is highlighted by `@streamdown/code` in `components/markdown.tsx`), artifacts (complete pages, games or long documents: tool-capable models call the `artifact` tool, the rest write `<artifact type="html|markdown" title="…">` in their text; prompt and tool in server-only `libs/artifact-tool.ts` (tolerant schema: a call without content asks the model to retry, and `/api/chat` passes `repairArtifactCall` so truncated arguments never abort the answer), not in voice mode; `libs/artifacts.ts` reads both (`splitArtifacts`, `toolArtifact`, `messageArtifacts`), `components/artifacts/` draws the card (with Descargar), the side panel with Vista previa / Código in a sandboxed iframe, and `download-menu.tsx` (shared download and "Descargar todo" as a .zip with `jszip`), `libs/artifacts.ts` also builds the iframe page (`artifactPage`: the model page with an in-memory `localStorage`, or a document as a white sheet that is also what prints as PDF); the panel downloads a page as .html and a document as PDF, Word (`libs/word-document.ts`, loaded with `import()`) or Markdown; `useArtifactPanel` inside `conversation.tsx` opens the panel while an artifact is being written; nothing new in the database), `ChatStarter` (the project page's composer; `libs/pending-start.ts`), `libs/assistant-context.ts` (server: system prompt = base + person → project → skills → voice; tools = web + `load_skill` + project + MCP, capped at `SITE.ai.maxTools`, without approval-needing ones in voice mode), `libs/attachments.ts` (Storage `storage:<path>` + signed URLs), `libs/usage.ts`. Sharing: `share-chat` / `unshare-chat` / `get-chat-share` (`chats.share_id`), public read-only page `app/share/[id]` → `get-shared-chat` (RPC `get_shared_chat`, security definer) + `SharedConversation`; `libs/share.ts` keeps only text, reasoning, sources and artifacts (no attachments or tool outputs). `export-chats` / `import-chats` (plain text, zod-validated batches).
- **user**: sign-in/up (email + Google OAuth via `app/auth/callback`), `UserMenu` → `SettingsDialog` with two groups: Configuración (General, Personalización, Proveedores, Uso, Control de datos, Cuenta) and Personalizar (Habilidades, Conectores, Extensiones: plugins' `ExtensionsTab`, loaded with `next/dynamic` so it neither weighs on the chat nor forms an import cycle). `openSettings(tab, scope?)` opens a section with Mías or Descubrir; the frame holds it as `SettingsView` (`tab`, `scope`, `notice`). Keys are saved with `save-provider-key` and never returned (only the last 4 chars). Global memory: `profiles.memory` / `memory_enabled`, rewritten after answers by server `scheduleUserMemory` (`libs/user-memory.ts`), shown in `buildSystemPrompt`, edited in `memory-section.tsx` (`update-memory`). Control de datos: `chat-transfer.tsx` + `libs/chat-archive.ts` (ChatGPT/Claude `conversations.json` parsers, batches under 1 MB, Markdown export).
- **voice**: dictation, the voice call (`VoiceCall`, `use-listening`, `use-microphone`, `use-answer-speaker`), read-aloud (`useReadAloud`, `ReadAloudBar`), `libs/speaker.ts` (browser or cloud voices through `/api/speech`), settings in `localStorage`. Server: `VOICE_PROMPT`, `synthesize`.
- **landing**: `/`, story-ordered sections, `motion` animations, the plasma `Orb`. Only real behaviour or items labelled "Próximamente"; no testimonials or metrics.
- **battle-ai**: `/battle`, one prompt to several models at once with live metrics, chart, podium and table. **Isolated on purpose**: no skills, tools, projects, extensions, memory or personalization; it only takes `AppShell` from `shell`, each lane gets `lane: LaneState` and `standing: LaneStanding`, and `/api/battle` uses only `battle-ai/server` and the base. Battles are not saved.
- **projects**: `/projects`, `/projects/[id]`: shared instructions, documents (PDF/text → chunks → optional embeddings, `match_project_chunks` hybrid search, cited as `[archivo · parte n]`) and memory rewritten after answers (`scheduleProjectMemory`, on top of base `libs/ai/server/memory.ts`); skills card per project.
- **skills**: no page of its own (created inside extensions). `libs/chat-skills.ts`: `loadChatSkills`, `buildSkillsPrompt` (progressive disclosure), `skillTools` (`load_skill`); `getSkillCommands` for the `/` menu.
- **tools**: MCP connections (`ConnectionsPanel` inside Extensiones → Mías → Conectores; catalog with OAuth, custom servers, approval mode per connection, "Permisos" list), `ToolCall` (approval card: No / Sí, siempre / Sí), server `loadMcpTools` (tools from stored definitions, the connection opens only when a tool runs), `webTools`, `loadAllowedTools` (in `libs/mcp-tools.ts` too). `getConnectors` feeds the catalog to the settings dialog. `src/libs/mcp/` (base): URL/network guards (SSRF), client, catalog, OAuth.
- **plugins** = **Extensiones** in the UI: lives only in the settings dialog (Habilidades · Conectores · Extensiones × Mías / Descubrir: `ExtensionsTab` loads its own data, the connector catalog through tools' `get-connectors`, and shows "Revisar extensiones" to admins; `components/extensions-browser.tsx`). `/extensions` only redirects to `/chat?settings=<kind>&scope=…` (old links and the MCP OAuth return, with `connected` / `oauth_error`), which `AppShell` reads with `settingsFromParams` (user `libs/settings-url.ts`) and then strips from the URL. Pages under it stay: editor (`/extensions/new`, `[slug]/edit`: form ⇄ YAML), plugin page, admin review (`/extensions/review`). `libs/manifest.ts` (zod, single source of truth), `libs/install.ts`. Lifecycle `draft → pending → published | rejected`; editing a published one returns it to `draft`. Official extensions in `plugins/examples/*.yaml`. Guides: `docs/extensiones.md`, `docs/skills.md`, `docs/conexiones.md`, `docs/plugins.md`.

### Base

`src/libs/ai/` (`providers.ts` catalog + `parseModelId`, `models.ts`, `efforts.ts`, `messages.ts`, `server/`: `credentials.ts` (full keys, deliberately not an action; `getModelCredential(model)` is the key check every route uses), `memory.ts` (shared by project and person memory: prompt, `isMemoryTurn`, `scheduleAfterAnswer`, `rewriteMemory`), `language-model.ts`, `provider-models.ts`, `friendly-error.ts`, `record-usage.ts`), `src/libs/mcp/`, `src/libs/supabase/` (`server.ts`, `session.ts`, `proxy.ts`, generated `database.types.ts`), `src/libs/profile.ts` (`getProfile`), `src/libs/commands.ts`, `src/libs/shortcuts.ts` (`SHORTCUTS`, the single list of keyboard shortcuts) + `src/hooks/use-shortcut.ts` + `src/components/shortcut-keys.tsx`, `src/libs/format.ts`, `src/libs/seo.ts`, `src/hooks/use-action-data.ts`, `src/components/` (`form/`, `markdown.tsx`, `models/`, `orb/`, `status-pill.tsx`, `switch.tsx`, `dialog-button.tsx`, `page-bar.tsx`, `confirm-dialog.tsx`, `rename-dialog.tsx`; `ui/` and `ai-elements/` are generated, then restyled).

### Supabase

Project "Many AI" in the dashboard (the app is May-O). Schema in `supabase/migrations/`; regenerate `database.types.ts` after changes. Tables: `profiles` (`role` changes only from SQL; `memory`, `memory_enabled`), `provider_keys`, `usage_events` (+ `usage_by_model` view), `chats` (`pinned_at`, `archived_at`, `share_id`; `search_chats` RPC, security invoker; `get_shared_chat` RPC, security definer, the only public read), `messages`, `projects`, `project_files`, `project_chunks`, `skills`, `project_skills`, `mcp_connections` (+ `mcp_oauth`), `tool_permissions`, `plugins`, `plugin_installs`; private buckets `attachments` and `project-files`. RLS on everything; every query uses the user's session client, never a service key. `guard_plugin_changes` sends an edited plugin back to `draft`; `review-plugin` only decides on the reviewed `updated_at`.

## Rules

- **Data loading**: a page loads on the server in `page.tsx` and passes props; something opened inside a page (menu, dialog, picker) loads with `useActionData(action)`. Both use the same actions.
- **Props**: more than ~8 props → group them in a named object (`choice`, `chatActions`, `lane`); if they all come from the frame, pass `frame`.
- **Simplicity**: junior-friendly code. Sections only join pieces; behaviour goes to hooks, logic to `libs/`, each database task to one action. Repeated snippets become one helper. Components with 4+ props declare `interface <Name>Props` above the component. React types are imported (`import type { ReactNode } from "react"`). File order: imports → constants → types → exported component/function → private helpers.
- **Comments**: `/** */` above functions, components, types and props only when the name doesn't say it all (max ~2 lines). Inside code, `//` for one line and `/* */` for several, only to explain a **why**.
- **Single source of truth**: `src/config/site.ts` (`SITE`) holds brand, routes, AI settings, storage, limits, voice and SEO. Never hardcode the brand name, a route or a limit. Not in `SITE`: UI copy, feature catalogs, model prompts, design tokens. `export const maxDuration` in route handlers must be a literal.
- **API keys**: no project-wide AI key and no provider env vars. Keys live in `provider_keys`, are read only on the server through `getProviderCredentials()` and never reach the browser. Local providers stay off unless `NEXT_PUBLIC_ENABLE_LOCAL_MODELS="true"` (SSRF risk). To add a provider: `PROVIDERS` entry, a `listX` in `provider-models.ts` if not OpenAI-compatible, a case in `createLanguageModel` and, if it reasons, in `reasoningOptions`. Document new env vars in `.env.example` and the README table.
- **Design**: see `DESIGN.md` (tokens and rules) and `PRODUCT.md`. Black, dark gray and white; surfaces separated by tint, overlays by shadow; Funnel Sans / Funnel Display; state colors `destructive` / `warning` / `success` / `info`; `--series-1…8` only for battle data. Theme via `next-themes` (`.dark` class).
- **SEO**: `src/libs/seo.ts` (`buildMetadata`, JSON-LD) derives everything from `SITE`; `app/manifest.ts`, `robots.ts`, `sitemap.ts`, brand images in `app/icon.tsx`, `apple-icon.tsx`, `opengraph-image.tsx`.
- **Styling**: Tailwind CSS v4; global stylesheet `src/styles/globals.css`. `next.config.ts` uses `typedRoutes: true`.

## Conventions

- Prettier: no semicolons, double quotes, no trailing commas, 80 cols, one JSX attribute per line; imports and Tailwind classes auto-sorted — run `pnpm prettier`.
- ESLint: `eslint-config-next` core-web-vitals + typescript, `eslint-config-prettier` last, plus the import rule. React Compiler rules are relaxed only for `src/components/ui` and `src/components/ai-elements`.
- Conventional Commits; branches `feat/`, `fix/`, `docs/`, `refactor/`, `chore/` (see `CONTRIBUTING.md`). User-visible changes go to `[Unreleased]` in `CHANGELOG.md`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
