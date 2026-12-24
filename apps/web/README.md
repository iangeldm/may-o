<div align="center">

<img src="./public/img/may-o-mockup.webp" width="860" alt="Portada de May-O: el orbe azul de energía sobre fondo oscuro con el título «Tu asistente de IA, a una palabra» y el botón Probar el chat" />

### Asistente personal de IA por texto y por voz, con modelos gratuitos o las claves de 8 proveedores

[![CI](https://github.com/iangeldm/may-o/actions/workflows/ci.yml/badge.svg)](https://github.com/iangeldm/may-o/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-000000)](../../LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-iangeldm-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

**[may-o.vercel.app](https://may-o.vercel.app/)** &nbsp;•&nbsp; **[Arquitectura](./docs/arquitectura.md)** &nbsp;•&nbsp; **[Extensiones](./docs/extensiones.md)** &nbsp;•&nbsp; **[Changelog](./CHANGELOG.md)**

</div>

---

## Qué es

May-O es un asistente al estilo de Jarvis: le escribes o le hablas y responde
con el modelo que elijas, desde los gratuitos de OpenRouter hasta tus claves de
OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral o xAI. No es un proveedor de
IA ni trae claves propias: cada persona conecta las suyas. Está en `v0.x`.

- **Chat y voz en el mismo lugar.** Streaming, adjuntos, razonamiento por pasos
  y un modo llamada que escucha, responde en voz alta y se calla si hablas.
- **Proyectos.** Instrucciones, documentos que la IA cita y memoria compartida.
- **Extensiones.** Skills con comandos `/` y servidores MCP declarados en YAML,
  sin código; 13 oficiales en [`plugins/examples/`](./plugins/examples).
- **Herramientas que piden permiso.** Conectores con inicio de sesión (Notion,
  Canva, Figma…) que preguntan antes de cambiar algo fuera del chat.
- **Batalla de modelos.** El mismo reto a varios modelos, lado a lado.

## Stack

Hecho con [Next.js](https://nextjs.org) 16 y [React](https://react.dev) 19 en
[TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com)
4, el [AI SDK](https://ai-sdk.dev) 7 en el navegador y [three.js](https://threejs.org)
para el orbe. El backend es **May-O Server** (`../server`, Express), el
mismo de la app de teléfono y la de escritorio: la sesión, los datos
([Supabase](https://supabase.com)), los modelos, la voz y los conectores pasan
por ahí, y la web no habla con Supabase. Las server actions lo llaman con `api`
(`src/libs/api/server.ts`) y el navegador hace streaming directo a sus rutas
`/api/chat`, `/api/battle`, `/api/title` y `/api/speech`. La decisión que lo
define: las claves de IA son de cada persona y solo las lee el servidor; cada
tabla tiene RLS y ninguna consulta usa una clave de servicio.

## Empezar

Requisitos: [Node.js](https://nodejs.org) 20.9+, [pnpm](https://pnpm.io) 11 y
May-O Server corriendo (con su proyecto de [Supabase](https://supabase.com)).

```bash
git clone https://github.com/iangeldm/may-o.git
cd may-o
pnpm install           # en la raíz: instala todo el monorepo
cd apps/web
cp .env.example .env   # NEXT_PUBLIC_API_URL: la dirección de May-O Server
pnpm dev               # http://localhost:3000
```

El esquema de la base de datos (migraciones de Supabase) vive en May-O Server. El
`ALLOWED_ORIGINS` del servidor debe incluir la dirección de la web
(`http://localhost:3000` en desarrollo, `https://may-o.vercel.app` en producción), y las claves de los conectores de
Google y Slack (`GOOGLE_MCP_*`, `SLACK_MCP_*`) van en el `.env` del servidor.
Las claves de IA se conectan en la app, en **Configuración → Proveedores**.

| Variable                          | Qué es                                                                                                                               |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_API_URL`             | **Obligatoria.** May-O Server, sin `/` final: `http://127.0.0.1:4000` en desarrollo, `https://may-o-server.vercel.app` en producción |
| `NEXT_PUBLIC_SITE_URL`            | URL pública del sitio, sin `/` final (SEO, sitemap, Open Graph): `https://may-o.vercel.app` en producción                            |
| `NEXT_PUBLIC_ENABLE_LOCAL_MODELS` | `"true"` solo si corre en tu equipo (Ollama, LM Studio…); si no, `false`                                                             |

La única ruta propia que queda es `/api/mcp/oauth/callback`: May-O Server le
reenvía el código del inicio de sesión de un conector y ella lo termina en el
servidor. "Entrar con Google" vuelve a la página `/auth/callback`.

| Comando               | Qué hace                                      |
| --------------------- | --------------------------------------------- |
| `pnpm dev`            | Servidor de desarrollo                        |
| `pnpm build`          | Build de producción (también revisa tipos)    |
| `pnpm start`          | Sirve la build de producción                  |
| `pnpm check`          | Tipos con TypeScript                          |
| `pnpm lint`           | ESLint, incluida la regla de imports          |
| `pnpm test`           | Tests con Vitest                              |
| `pnpm prettier`       | Formatea todo el proyecto                     |
| `pnpm prettier:check` | Verifica el formato sin cambiar archivos (CI) |

## Crear una extensión

Una extensión es un manifiesto: declara skills y, si quieres, servidores MCP.
Se escribe en el editor de `/extensions/new` o directamente en YAML:

```yaml
name: Escritura
slug: escritura
version: 2.0.0
description: Corrige como un editor y cambia el tono sin perder el mensaje.
category: escritura
icon: pen
skills:
  - name: Corregir
    command: corregir
    description: Corrige ortografía, gramática y puntuación.
    instructions: Eres editor de español. Corriges sin cambiar la voz.
```

Al guardar funciona en tu cuenta: escribe `/corregir` en el chat. Formato
completo en [`docs/plugins.md`](./docs/plugins.md).

## Documentación

| Documento                                        | Contenido                                            |
| ------------------------------------------------ | ---------------------------------------------------- |
| [`docs/arquitectura.md`](./docs/arquitectura.md) | Cómo está organizado el código y por dónde empezar   |
| [`docs/extensiones.md`](./docs/extensiones.md)   | Crear, publicar e instalar extensiones               |
| [`docs/skills.md`](./docs/skills.md)             | Cómo se escribe una skill y los comandos `/`         |
| [`docs/conexiones.md`](./docs/conexiones.md)     | Herramientas, conectores MCP y permisos              |
| [`docs/plugins.md`](./docs/plugins.md)           | El formato del manifiesto de una extensión           |
| [`SECURITY.md`](../../SECURITY.md)               | Cómo reportar una vulnerabilidad sin hacerla pública |

## Licencias

- **Código:** MIT, en [`LICENSE`](../../LICENSE).
- **Logos de proveedores** (`public/logos`): de
  [@lobehub/icons-static-svg](https://www.npmjs.com/package/@lobehub/icons-static-svg);
  cada marca es de su dueño.

## Support the project

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-Support%20May--O-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/iangeldm)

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
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/img/verlun-signature-dark.svg">
    <img src="../../docs/img/verlun-signature-light.svg" width="136" height="48" alt="Developed by Verlun">
  </picture>
</a>

</div>
