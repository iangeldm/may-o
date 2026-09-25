# Cómo está organizado el código

May-O se divide en **features**: carpetas que agrupan todo lo de una parte de la app (el chat, los proyectos, la voz…). Lo que usan varias features vive en la **base**.

```
src/
  components/ libs/ hooks/ config/ types/   ← BASE: lo que usan varias features
  features/<nombre>/                         ← FEATURES: cada parte de la app
app/                                         ← páginas y rutas de la API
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

## Cómo se arma una página privada

1. `app/(chat)/projects/page.tsx` llama a `loadShell()` (de `@/features/chat/server`): perfil, conversaciones y proyectos del sidebar. Sin sesión, redirige a `/signin`.
2. Carga sus propios datos y dibuja la pantalla: `<Projects shell={shell} projects={…} />`.
3. La pantalla se envuelve en el marco: `<AppShell data={shell}>{(frame) => …}</AppShell>`. `frame` trae los modelos, abrir el sidebar y abrir Configuración.

## La plantilla de una acción

Todas siguen los mismos pasos:

```ts
"use server"

/** Cambia el nombre de una conversación. */
export async function renameChat(
  chatId: string,
  title: string
): Promise<ActionResult> {
  // 1. Leer y validar la entrada.
  const name = title.trim().slice(0, SITE.limits.chat.renameLength)
  if (!name) return { error: "Escribe un nombre." }

  // 2. La sesión: nunca se recibe un id de usuario.
  const { supabase, user } = await getSession()
  if (!user) return { error: NO_SESSION }

  // 3. Solo las filas del usuario (RLS también lo exige).
  const { error } = await supabase
    .from("chats")
    .update({ title: name })
    .eq("id", chatId)
    .eq("user_id", user.id)
  if (error) return { error: SAVE_ERROR }

  // 4. Refrescar lo que cambió y devolver.
  revalidatePath(SITE.routes.chat, "layout")
  return {}
}
```

Las lecturas (`get-*`) devuelven datos, y `[]` o `null` sin sesión. Las escrituras devuelven `ActionResult` en español. Lo que se sale del molde (`sign-in` aún no tiene sesión, `review-plugin` exige admin…) lo dice en un comentario.

## La batalla va sola

La batalla (`battle-ai`) prueba a los modelos **sin ayuda**: nada de skills, herramientas, proyectos, extensiones, memoria ni personalización. Del resto solo toma el marco (`AppShell` del chat), y `/api/battle` solo usa `battle-ai/server` y la base. `architecture.test.ts` falla si alguien le conecta otra feature.

## Por dónde empezar

1. **`src/config/site.ts`**: todos los datos fijos (rutas, límites, marca). Nada de eso se escribe a mano en otro lado.
2. **Una página**, por ejemplo `app/(chat)/projects/page.tsx`.
3. **Su pantalla**, `src/features/projects/sections/projects.tsx`.
4. **Una acción**, por ejemplo `src/features/projects/actions/create-project.ts`.
5. **El chat:** `app/api/chat/route.ts` está numerado paso a paso; `src/features/chat/libs/assistant-context.ts` junta instrucciones y herramientas de proyectos, skills, tools y voz; `src/features/chat/hooks/use-conversation.ts` tiene todo lo que hace la conversación en el navegador.

## Comentarios

- `/** */` arriba de funciones, componentes, tipos y props cuando el nombre no lo dice todo (el editor lo muestra al pasar el mouse).
- Dentro del código, `//` para una línea y `/* */` para varias, solo para explicar un **por qué**.

## Recetas

**Una acción nueva:** crea `actions/<verbo>-<cosa>.ts` copiando una parecida (por ejemplo `toggle-connection.ts`).

**Una página privada nueva:** agrega la ruta en `SITE.routes`, crea la pantalla en `sections/` envuelta en `AppShell` y su `app/(chat)/<ruta>/page.tsx` con `loadShell()`.

**Un diálogo de "¿Eliminar…?" o "Renombrar":** usa `ConfirmDialog` o `RenameDialog` de `src/components/`.

## Antes de subir cambios

```bash
pnpm prettier && pnpm check && pnpm lint && pnpm test && pnpm build
```
