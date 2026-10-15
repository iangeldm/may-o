# Guía de contribución: May-O (web)

Lo común a todo el monorepo (bugs, ramas, commits, pull requests y proveedores nuevos) está en la [guía de contribución](../../CONTRIBUTING.md) de la raíz. Aquí va solo lo propio de la web.

## Formas de contribuir

- Integrar nuevos proveedores o modelos gratuitos (las demás apps los muestran solos).
- Mejorar el chat, las extensiones, las skills y los conectores.

## Reportar bugs

Además de lo que pide la guía común, incluye el navegador y el sistema operativo.

## Configurar el entorno

Requisitos: Node.js **20.9+** y pnpm **11+**.

```bash
pnpm install   # en la raíz del monorepo
cd apps/web

# Configura las variables de entorno
cp .env.example .env

# Inicia el servidor de desarrollo (http://localhost:3000)
pnpm dev
```

## Antes del PR

```bash
pnpm check
pnpm lint
pnpm test
pnpm prettier:check
pnpm build
```

## Estilo de código

- **Estilos**: Tailwind CSS; las clases se ordenan automáticamente con Prettier.
- **Componentes**: preferir Server Components; usar `"use client"` solo cuando sea necesario.
- **Next.js**: este proyecto usa Next.js 16, que tiene cambios importantes respecto a versiones anteriores. Consulta la documentación en `node_modules/next/dist/docs/` antes de usar APIs del framework.
- **Secretos**: las claves de API solo se usan en código de servidor. Nunca uses el prefijo `NEXT_PUBLIC_` para ellas.
- **Copias**: el escritorio y el teléfono copian partes de la web; si cambias algo copiado, avisa en el PR. Las reglas completas están en [AGENTS.md](./AGENTS.md).
