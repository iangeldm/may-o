# Cómo está organizado el código

May-O se divide en **features**: carpetas que agrupan todo lo de una parte de la app (el chat, los proyectos, la voz…). Lo que usan varias features vive en la **base**.

Esta web es solo un **cliente**: el backend es **May-O Server** (`../may-o-server`, `https://may-o-server.vercel.app`), el único que habla con Supabase y con los proveedores de IA. Las server actions lo llaman con `api` (`src/libs/api/server.ts`) y el navegador abre los streams (chat, batalla, títulos, voz) directo contra él con `apiUrl` + `apiHeaders` (`src/libs/api/index.ts`). La dirección sale de `NEXT_PUBLIC_API_URL`.

```
src/
  components/ libs/ hooks/ config/ types/   ← BASE: lo que usan varias features
  features/<nombre>/                         ← FEATURES: cada parte de la app
app/                                         ← páginas (y un solo route handler: /api/mcp/oauth/callback)
```

## La regla de imports

Una feature puede usar otra, pero **solo por su puerta**:

- `@/features/chat`: su `index.ts` (lo del navegador: pantallas, componentes, tipos);
- `@/features/chat/server`: su `server.ts` (lo del servidor);
- `@/features/chat/actions/<acción>`: una server action suelta.

Todo lo demás de la carpeta es privado. La base nunca importa features.

`pnpm lint` revisa esta regla y `pnpm test` la revisa también con imports relativos (`src/libs/architecture.test.ts`).

## Qué hay en una feature

| Carpeta       | Qué va                                                          | Ejemplo                         |
| ------------- | --------------------------------------------------------------- | ------------------------------- |
| `actions/`    | Una server action por archivo, con el nombre de la función      | `rename-chat.ts` → `renameChat` |
| `libs/`       | Lógica sin React. Las de servidor llevan `import "server-only"` | `libs/usage.ts`                 |
| `hooks/`      | Comportamiento de React (estado, efectos)                       | `hooks/use-conversation.ts`     |
| `components/` | Piezas que se ven, agrupadas por zona                           | `components/header/`            |
| `sections/`   | Las pantallas: guardan el estado y juntan componentes           | `sections/chat.tsx`             |
| `index.ts`    | La puerta para el navegador                                     |                                 |
| `server.ts`   | La puerta para el servidor                                      |                                 |

Los tests (`*.test.ts`) van junto al archivo que prueban. Lo que se puede probar sin React va en `libs/` justamente para poder probarlo. Una pieza pequeña que usa un solo archivo vive dentro de ese archivo.

## El marco de la app (`shell`)

La feature `shell` es lo que rodea a cada página privada: el sidebar (conversaciones y proyectos), el menú de usuario, Configuración y la lista de modelos. Las demás features (chat, proyectos, extensiones, batalla) solo ponen su pantalla adentro.

## Cómo se arma una página privada

1. `app/(chat)/projects/page.tsx` llama a `loadShell()` (de `@/features/shell/server`): perfil, conversaciones y proyectos del sidebar. Sin sesión, redirige a `/signin`.
2. Carga sus propios datos y dibuja la pantalla: `<Projects shell={shell} projects={…} />`.
3. La pantalla se envuelve en el marco: `<AppShell data={shell}>{(frame) => …}</AppShell>`. `frame` trae los modelos, los proyectos, la lista de chats (renombrar, borrar, mover), abrir el sidebar y abrir Configuración. Si una pieza necesita varias de esas cosas, recibe `frame` entero en vez de cada una por separado.

## Cómo se cargan los datos

Hay dos formas, y cada una tiene su lugar:

- **Una página** carga en el servidor, en su `page.tsx`, y se los pasa a la pantalla como props (llega lista, sin "Cargando…").
- **Algo que se abre dentro de una página** (un menú, el modal de Configuración, un selector) carga al abrirse con `useActionData(acción)`, que devuelve `{ data, failed }`.

Las dos usan las mismas server actions: nunca hay dos caminos para el mismo dato.

## La plantilla de una acción

Todas siguen los mismos pasos:

```ts
"use server"

/** El nombre de una conversación (a mano o el que escribe la IA). */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  // 1. May-O Server valida, mira la sesión (el token de las cookies) y guarda.
  const result = await api
    .patch<ActionResult>(`/chats/${chatId}`, { title })
    .catch(apiError)

  // 2. Refrescar lo que cambió y devolver lo que respondió el servidor.
  revalidatePath(SITE.routes.chat, "layout")
  return result
}
```

Las acciones no tienen lógica de base de datos ni reciben un id de usuario: el servidor sabe quién es por el token. Las lecturas (`get-*`) caen a `[]` o `null` con `.catch(() => …)`; las escrituras usan `.catch(apiError)` y devuelven `ActionResult` con el mensaje en español del servidor. Lo que se sale del molde (`sign-in` aún no tiene sesión, `finish-sign-in` guarda las cookies…) lo dice en un comentario.

## La batalla va sola

La batalla (`battle-ai`) prueba a los modelos **sin ayuda**: nada de skills, herramientas, proyectos, extensiones, memoria ni personalización. Del resto solo toma el marco (`AppShell` de `shell`), y `libs/battle-chat.ts` habla con el `/api/battle` de May-O Server, que tampoco le agrega nada. `architecture.test.ts` falla si alguien le conecta otra feature.

## Por dónde empezar

1. **`src/config/site.ts`**: todos los datos fijos (rutas, límites, marca). Nada de eso se escribe a mano en otro lado.
2. **Una página**, por ejemplo `app/(chat)/projects/page.tsx`.
3. **Su pantalla**, `src/features/projects/sections/projects.tsx`.
4. **Una acción**, por ejemplo `src/features/projects/actions/create-project.ts`.
5. **El marco:** `src/features/shell/sections/app-shell.tsx` (qué le da `frame` a cada pantalla).
6. **El chat:** `src/features/chat/hooks/use-conversation.ts` tiene todo lo que hace la conversación en el navegador y abre el stream contra el `/api/chat` de May-O Server. Las instrucciones y herramientas (proyectos, skills, conectores, voz) se juntan allá (`src/utils/chat-context.ts` en `../may-o-server`).

## Props: cuántas y cómo

- Si un componente recibe más de ~8 props, agrúpalas en un objeto con nombre: `choice: ModelChoice` (el modelo elegido y cómo cambiarlo), `chatActions: ChatActions` (renombrar, borrar, mover), `lane: LaneState` y `standing: LaneStanding` en la batalla.
- Si las props salen todas del marco, pasa `frame` entero.
- Si un archivo pasa de ~250 líneas y hace dos cosas distintas, ordénalo por secciones o sepáralo en dos.

## Comentarios

- `/** */` arriba de funciones, componentes, tipos y props cuando el nombre no lo dice todo (el editor lo muestra al pasar el mouse).
- Dentro del código, `//` para una línea y `/* */` para varias, solo para explicar un **por qué**.

## Recetas

**Una acción nueva:** crea `actions/<verbo>-<cosa>.ts` copiando una parecida (por ejemplo `toggle-connection.ts`).

**Una página privada nueva:** agrega la ruta en `SITE.routes`, crea la pantalla en `sections/` envuelta en `AppShell` y su `app/(chat)/<ruta>/page.tsx` con `loadShell()`.

**Un diálogo de "¿Eliminar…?" o "Renombrar":** usa `ConfirmDialog` o `RenameDialog` de `src/components/`. Los dos reciben una función que devuelve el error (o nada) y se encargan solos de "ocupado", del error y de cerrarse.

**Una lista que llega del servidor y se cambia antes de guardar** (mover, fijar, apagar): `useSyncedState(lista)` de `src/hooks/`. Vuelve a tomar la del servidor cuando llega nueva, sin `useEffect`.

**Copiar, descargar o mostrar una cifra:** `useCopy()` (`src/hooks/`), `downloadBlob()` (`src/libs/download.ts`) y los formatos de `src/libs/format.ts` (tokens, costo, ms, velocidad, fechas y `plural`). No los escribas de nuevo.

## Antes de subir cambios

```bash
pnpm prettier && pnpm check && pnpm lint && pnpm test && pnpm build
```
