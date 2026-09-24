# Cómo está organizado el código

May-O se divide en **features**: carpetas que agrupan todo lo de una parte de la app (el chat, los proyectos, la voz…). Hay una sola regla:

> **Una feature nunca importa otra.** Cuando dos features tienen que trabajar juntas, las une un **conector**.

```
Feature  ⇄  Conector  ⇄  Feature
```

`pnpm lint` revisa esta regla: si una feature importa otra, falla y te dice que uses un conector. `pnpm test` la revisa también con imports relativos (`src/connectors/architecture.test.ts`).

## Las tres capas

```
src/
  components/ libs/ hooks/ config/ types/   ← BASE: lo que usan varias features
  features/<nombre>/                         ← FEATURES: cada parte de la app
  connectors/                                ← CONECTORES: unen features
app/                                         ← páginas y rutas de la API
```

| Capa         | Puede importar                                 | Ejemplos                                                                       |
| ------------ | ---------------------------------------------- | ------------------------------------------------------------------------------ |
| **Base**     | Solo la base                                   | `Markdown`, el `Orb`, los formularios, los proveedores de IA, el cliente MCP   |
| **Feature**  | Su propia carpeta y la base                    | `chat`, `projects`, `skills`, `tools`, `voice`, `plugins`, `battle-ai`, `user` |
| **Conector** | La base y las features, **solo por su puerta** | `assistant.ts`, `app-shell.tsx`, `chat-plugs.ts`, `pages/*`                    |

La **puerta** de una feature es su `index.ts` (`@/features/chat`) o, para el servidor, su `server.ts` (`@/features/chat/server`). Lo demás de la carpeta es privado.

## ¿Dónde va lo que escribo?

- **Lo usa una sola feature:** dentro de esa feature.
- **Lo usan varias, y es una pieza suelta** (un componente, un tipo, una función): en la base.
- **Une la lógica de dos o más features:** en un conector.

## Cómo recibe una feature lo que no es suyo

Hay tres formas, todas simples:

1. **Un hueco (slot).** La feature deja un prop para la pieza que no es suya, y el conector la pone.

   ```tsx
   // plugins: "aquí va el panel de conexiones, no sé cuál"
   renderConnections: (start) => ReactNode

   // conector: "va el de la feature tools"
   renderConnections={(start) => <ConnectionsPanel … />}
   ```

2. **Un callback.** La feature pide una función en vez de importar una acción ajena.

   ```tsx
   // user: la pestaña de datos no sabe borrar chats…
   <DataTab onDeleteAllChats={onDeleteAllChats} />

   // …el conector del marco le pasa la acción del chat.
   <UserMenu onDeleteAllChats={deleteChats} />
   ```

3. **Los enchufes del chat (`ChatPlugs`).** El chat usa piezas de varias features (voz, herramientas, comandos). Declara la forma de cada una en `chat/types.ts`, y `src/connectors/chat-plugs.ts` las enchufa:

   ```ts
   export const CHAT_PLUGS: ChatPlugs = {
     ToolCall, // de tools
     VoiceControls,
     VoiceCall,
     ReadAloudBar,
     useReadAloud, // de voice
     loadCommands: getSkillCommands // de skills
   }
   ```

   Si una pieza no encaja con la forma pedida, TypeScript avisa en ese archivo.

**Tipos propios:** cada feature describe con sus propios tipos los datos que recibe (por ejemplo, `ProjectSkill` en proyectos). TypeScript acepta el objeto de otra feature si tiene la misma forma, así que no hace falta importar sus tipos.

## Un ejemplo completo: el chat usa herramientas

1. La página `/chat` (`app/(chat)/chat/page.tsx`) carga el marco con `loadFrame()` y dibuja `ChatConnector`.
2. `ChatConnector` (`src/connectors/pages/chat.tsx`) pone el chat dentro del marco (`AppShell`) y le pasa `CHAT_PLUGS`.
3. Cuando la IA usa una herramienta, el chat dibuja `ToolCall`, sin saber que viene de la feature `tools`.
4. En el servidor, `/api/chat` llama a `buildAssistantContext` (`src/connectors/assistant.ts`). Ese conector junta las instrucciones y las herramientas de proyectos, skills, tools y voz.

## Los conectores que hay hoy

| Conector        | Qué une                                                      |
| --------------- | ------------------------------------------------------------ |
| `assistant.ts`  | chat ⇄ proyectos · skills · herramientas · voz (servidor)    |
| `app-shell.tsx` | chat (conversaciones, modelos) ⇄ proyectos (árbol) ⇄ usuario |
| `load-frame.ts` | lo que carga el marco en cada página privada (servidor)      |
| `chat-plugs.ts` | chat ⇄ voz · herramientas · skills                           |
| `pages/*.tsx`   | una página privada: el marco + su pantalla + sus huecos      |

## La batalla va sola

La batalla (`battle-ai`) prueba a los modelos **sin ayuda**: nada de skills, herramientas, proyectos, extensiones, memoria ni personalización. Cada modelo recibe solo el reto y las instrucciones de la batalla. Por eso `battle-ai` y `/api/battle` solo usan su propia carpeta y la base; lo único que comparte con el resto es el marco de la página (el sidebar). `architecture.test.ts` falla si alguien le conecta otra feature.

## Por dónde empezar

Si abres el proyecto por primera vez, lee en este orden:

1. **`src/config/site.ts`**: todos los datos fijos (rutas, límites, textos de marca). Nada de eso se escribe a mano en otro lado.
2. **Una página**, por ejemplo `app/(chat)/projects/page.tsx`: carga datos en el servidor y dibuja su conector.
3. **Su conector**, `src/connectors/pages/projects.tsx`: pone la pantalla dentro del marco.
4. **La pantalla**, `src/features/projects/sections/projects.tsx`: guarda el estado y junta componentes.
5. **Una acción**, por ejemplo `src/features/projects/actions/create-project.ts`: todas siguen los mismos pasos (leer y validar → sesión → consultar → `revalidatePath` → devolver).

Después, el chat: `app/api/chat/route.ts` está numerado paso a paso (1 a 6) y `src/features/chat/hooks/use-conversation.ts` tiene todo lo que hace la conversación en el navegador.

## Qué hay en cada carpeta de una feature

| Carpeta       | Qué va                                                          | Ejemplo                         |
| ------------- | --------------------------------------------------------------- | ------------------------------- |
| `actions/`    | Una server action por archivo, con el nombre de la función      | `rename-chat.ts` → `renameChat` |
| `libs/`       | Lógica sin React. Las de servidor llevan `import "server-only"` | `libs/usage.ts`                 |
| `hooks/`      | Comportamiento de React (estado, efectos)                       | `hooks/use-conversation.ts`     |
| `components/` | Piezas que se ven, agrupadas por zona                           | `components/header/`            |
| `sections/`   | Las pantallas: guardan el estado y juntan componentes           | `sections/chat.tsx`             |
| `index.ts`    | La puerta para el navegador                                     |                                 |
| `server.ts`   | La puerta para el servidor                                      |                                 |

Los tests (`*.test.ts`) van junto al archivo que prueban. Lo que se puede probar sin React (cuentas, validaciones, textos) va en `libs/` justamente para poder probarlo.

## Recetas

**Una acción nueva:** crea `actions/<verbo>-<cosa>.ts` con `"use server"`, copia los pasos de una parecida (por ejemplo `toggle-connection.ts`) y devuelve un `ActionResult` en español.

**Una página privada nueva:**

1. Agrega la ruta en `SITE.routes`.
2. Crea la pantalla en `sections/` con un prop `onOpenSidebar`.
3. Crea su conector en `src/connectors/pages/` (copia `projects.tsx`).
4. Crea `app/(chat)/<ruta>/page.tsx`: `loadFrame()` → tus datos → el conector.

**Una feature que necesita algo de otra:** no la importes. Deja un hueco o un callback en tu pantalla y llénalo desde el conector de la página (mira `ExtensionsConnector` o `ProjectConnector`).

**Un diálogo de "¿Eliminar…?" o "Renombrar":** usa `ConfirmDialog` o `RenameDialog` de `src/components/`.

## Antes de subir cambios

```bash
pnpm prettier && pnpm check && pnpm lint && pnpm test && pnpm build
```

Si `pnpm lint` o `pnpm test` fallan por la arquitectura, el mensaje dice qué import rompe la regla y en qué archivo.
