<div align="center">

<img src="docs/img/logo.png" width="112" height="112" alt="May-O logo">

# May-O

### Personal AI assistant by text and by voice: web, desktop, phone, server and terminal in one repository

[![CI](https://github.com/iangeldm/may-o/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/iangeldm/may-o/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Electron](https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![Expo](https://img.shields.io/badge/Expo-57-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License](https://img.shields.io/badge/license-MIT-000000)](LICENSE)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-iangeldm-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

[**Open the app**](https://may-o.vercel.app) &nbsp;•&nbsp;
[**Getting started**](#getting-started) &nbsp;•&nbsp;
[**Changelog**](CHANGELOG.md) &nbsp;•&nbsp;
[**Contributing**](CONTRIBUTING.md) &nbsp;•&nbsp;
[**Support**](#support-the-project)

[<img src="apps/web/public/img/may-o-mockup.webp" width="880" alt="Cover of May-O: the blue energy orb on a dark background with the title «Tu asistente de IA, a una palabra» and the button to try the chat">](https://may-o.vercel.app)

</div>

---

## What it is

May-O is an assistant in the style of Jarvis: you write or talk to it and it
answers with the model you choose, from the free ones in OpenRouter to your own
keys of OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral or xAI. It isn't an AI
provider and has no keys of its own. It's in `v0.x`, and its interface is in
Spanish.

- **Web**: streaming chat with attachments, voice calls, projects with documents and memory, extensions, connectors that ask for permission and model battles.
- **Desktop**: everything in the web plus what only your computer can do: «Hey Mayo» with local whisper, actions on the PC and **Work**, the agent that reads, edits and runs in a folder of yours.
- **Phone**: the same account on iOS and Android.
- **Terminal**: `mayo`, the agent in a TUI, without interface, as a server for several people or in messaging apps.
- **Private by design**: Work, the desktop voice and what the microphone hears stay on your computer. Each person's AI keys are encrypted and only the server reads them.

## Stack

[TypeScript](https://www.typescriptlang.org/) in the whole repository, with
[pnpm](https://pnpm.io/) workspaces and [Turborepo](https://turborepo.com/). The
models go through the [AI SDK](https://ai-sdk.dev/); the data, the accounts and
the files through [Supabase](https://supabase.com/). The tests run with
[Vitest](https://vitest.dev/), and Playwright on the desktop.

| Folder                               | What it is                                              | Made with          |
| ------------------------------------ | ------------------------------------------------------- | ------------------ |
| [`apps/web`](apps/web)               | The web and the landing page                            | Next.js            |
| [`apps/desktop`](apps/desktop)       | Windows, macOS and Linux                                | Electron, Next.js  |
| [`apps/mobile`](apps/mobile)         | iOS and Android                                         | Expo, React Native |
| [`apps/server`](apps/server)         | The only backend                                        | Express, Supabase  |
| [`apps/cli`](apps/cli)               | The terminal                                            | Node.js, Ink       |
| [`packages/agent`](packages/agent)   | The engine: loop, tools, permissions, memory and skills | AI SDK             |
| [`packages/config`](packages/config) | Shared Prettier and TypeScript settings                 | —                  |

```text
            ┌──────────── apps/server (Express + Supabase) ────────────┐
            │  session · data (RLS) · models · voices · MCP connectors │
            └───────▲──────────────────▲──────────────────▲────────────┘
                    │ Bearer           │ Bearer           │ Bearer
              apps/web           apps/desktop        apps/mobile
              (Next.js)      (Electron + Next.js)    (Expo / RN)
                                      │
                               packages/agent ◄──── apps/cli (mayo)
                           (Work, voice, local MCP)  (TUI, serve, gateway)
```

- **One backend**: only `apps/server` talks to Supabase. The clients send the session as `Bearer`.
- **No service key**: each query uses the token of whoever calls, and RLS protects each row.
- **The engine imports no interface**: `packages/agent` never imports Next.js, React, Electron or Express.

## Getting started

Requirements:

- **Node.js** 22.13 or later
- **pnpm** 11.17.0 (set in `packageManager`; don't use npm or yarn)
- For the server, a Supabase project with the migrations of `apps/server/supabase/`

```bash
git clone https://github.com/iangeldm/may-o.git
cd may-o
pnpm install           # once, at the root
pnpm dev:web           # http://localhost:3000
```

Each app reads its own `.env` (copy its `.env.example`). To work on a client you
can point it to the production server or start the local one:

| App      | Command            | Main variable                              | Local address        |
| -------- | ------------------ | ------------------------------------------ | -------------------- |
| Web      | `pnpm dev:web`     | `NEXT_PUBLIC_API_URL`                      | `localhost:3000`     |
| Desktop  | `pnpm dev:desktop` | `NEXT_PUBLIC_API_URL`                      | `127.0.0.1:47831`    |
| Phone    | `pnpm dev:mobile`  | `EXPO_PUBLIC_API_URL`                      | Expo                 |
| Server   | `pnpm dev:server`  | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | `127.0.0.1:4000/api` |
| Terminal | `pnpm dev:cli`     | `mayo setup`                               | `mayo serve`: `4747` |

`pnpm verify` runs types, lint, tests and format for everything, and `pnpm build`
builds it. CI only checks the projects that changed.

## Documentation

| Document                                   | Contents                                            |
| ------------------------------------------ | --------------------------------------------------- |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)       | How to contribute: bugs, branches, commits and PRs  |
| [`SECURITY.md`](SECURITY.md)               | How to report a vulnerability privately             |
| [`CHANGELOG.md`](CHANGELOG.md)             | History of changes                                  |
| [`PRODUCT.md`](PRODUCT.md)                 | Product: users, purpose and principles              |
| [`DESIGN.md`](DESIGN.md)                   | Design system of the web, the desktop and the phone |
| [`AGENTS.md`](AGENTS.md)                   | Map of the repository and code rules                |
| [`SUPPORT.md`](SUPPORT.md)                 | Where to ask for help                               |
| [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | Code of conduct                                     |
| [`specs/`](specs/README.md)                | Specs of the big features                           |

## Support the project

If May-O is useful to you, you can buy me a coffee or give the repo a star ⭐.

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Support%20May--O-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

## License

Code released under the [MIT](LICENSE) license, copyright of
[Verlun](https://verlun.com). `packages/agent` and `apps/cli` adapt some pieces of
[opencode](https://github.com/sst/opencode) and
[hermes-agent](https://github.com/NousResearch/hermes-agent), also MIT; the notices
are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The README of each app
lists its fonts, logos and voice models.

## Author

**Angel De La Torre**

- GitHub: [@iangeldm](https://github.com/iangeldm)
- LinkedIn: [@iangeldm](https://www.linkedin.com/in/iangeldm)
- X: [@iangeldm](https://x.com/iangeldm)
- Website: [angeldm.dev](https://angeldm.dev)

---

<div align="center">

If anything in this repo helped you, leave a star ⭐

A project by [Angel DM](https://angeldm.dev)

<a href="https://verlun.com">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/img/verlun-signature-dark.svg">
    <img src="docs/img/verlun-signature-light.svg" width="136" height="48" alt="Developed by Verlun">
  </picture>
</a>

</div>
