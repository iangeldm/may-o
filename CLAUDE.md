# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

Many IA: web chat assistant that aggregates **free AI models** (chat, text generation, image generation). Early stage (`v0.x`) — currently only the Next.js scaffold plus SEO infrastructure exists; chat, providers, model selector, image generation and history are still on the roadmap (see `README.md`). User-facing content and docs are in Spanish (`es-CO`).

## Commands

Package manager is **pnpm** (Node >= 20.9, required by Next 16).

```bash
pnpm dev              # dev server at http://localhost:3000
pnpm build            # production build (also runs type-checking)
pnpm start            # serve production build
pnpm lint             # ESLint (flat config)
pnpm prettier         # format everything
pnpm prettier:check   # CI format check
```

No test runner is configured yet. There is no standalone typecheck script; use `pnpm exec tsc --noEmit`.

CI (`.github/workflows/ci.yml`) runs a matrix of `pnpm check`, `pnpm eslint`, `pnpm prettier:check`, then `pnpm build` with `NEXT_PUBLIC_SITE_URL` set. `check` and `eslint` scripts do not exist in `package.json` yet — keep CI and scripts in sync when touching either.

## Architecture

- **Routing**: App Router lives in the root `app/` directory (not `src/app`). Everything else lives in `src/` and is imported via the `@/*` → `./src/*` alias.
- **Single source of truth for site data**: `src/config/site.ts` exports a `SITE` object (`as const`) holding branding, contact, navigation, legal pages and all SEO settings. Its base URL comes from `NEXT_PUBLIC_SITE_URL` (trailing slash stripped, defaults to `http://localhost:3000`). Its contents are still placeholder template data ("Acme") to be replaced.
- **SEO pipeline**: `src/libs/seo.ts` derives everything from `SITE`:
  - `buildMetadata(options)` returns a Next `Metadata` object (canonical/hreflang alternates, robots, Open Graph, Twitter). Pages export `metadata = buildMetadata({...})`; `app/layout.tsx` spreads it and adds `metadataBase`, title template, manifest and icons.
  - `buildBusinessSchema`, `buildWebsiteSchema`, `buildBreadcrumbSchema` produce JSON-LD, rendered through `src/components/seo/JsonLd.tsx` (escapes `<`). Root layout injects business + website schemas on every page.
  - `app/manifest.ts`, `app/robots.ts`, `app/sitemap.ts` are metadata route files that also read from `SITE`. `SITE.seo.noindex` globally disables indexing.
- **Styling**: Tailwind CSS v4 via `@tailwindcss/postcss`; global stylesheet is `src/styles/globals.css` (also referenced by Prettier's `tailwindStylesheet`).
- **next.config.ts**: `typedRoutes: true` (links/hrefs are type-checked against real routes), `poweredByHeader: false`, AVIF/WebP images.

## Conventions

- Prettier: no semicolons, double quotes, no trailing commas, 80 cols, one JSX attribute per line. Imports auto-sorted (react → next → third-party → `@/` → relative → CSS) and Tailwind classes auto-sorted by plugins — run `pnpm prettier` instead of ordering by hand.
- ESLint: `eslint-config-next` core-web-vitals + typescript, with `eslint-config-prettier` last.
- Conventional Commits; branches prefixed `feat/`, `fix/`, `docs/`, `refactor/`, `chore/` (see `CONTRIBUTING.md`). Add user-visible changes to `[Unreleased]` in `CHANGELOG.md`.
- AI provider API keys must stay server-only (never `NEXT_PUBLIC_`); document new env vars in `.env.example` and the README table. New providers must have a usable free tier.
