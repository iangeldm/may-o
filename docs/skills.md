# Skills y comandos con `/`

Una **skill** es una forma de trabajar que May-O recuerda: instrucciones que escribes una vez y reutilizas siempre. Por ejemplo, "resume en 3 viñetas", "corrige sin cambiar mi tono" o "redacta correos formales".

Las skills viven dentro de **[extensiones](./extensiones.md)**. Para tener las tuyas, crea una extensión (puede tener una sola skill) en **Configuración → Extensiones → + Agregar → Crear extensión**. Queda privada y funciona al instante en tu cuenta.

## Cómo se escribe una skill

En el editor de la extensión, cada skill tiene:

| Campo             | Para qué sirve                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| **Nombre**        | Cómo se llama, por ejemplo "Resumir".                                                          |
| **Comando**       | Opcional. El atajo que escribes con `/`, por ejemplo `resumir`. Minúsculas, números o guiones. |
| **Cuándo usarla** | Una frase que la IA lee para decidir si la usa: "Resume textos o documentos largos".           |
| **Instrucciones** | Lo que debe hacer la IA, en Markdown: pasos, formato de la respuesta, límites.                 |

Consejo: escribe las instrucciones como se las darías a una persona. Di qué hacer, en qué orden y cómo entregar el resultado (viñetas, tabla, largo máximo…). Usa **Vista previa** para ver cómo se leen.

## Dos formas de usarla

### 1. Con su comando

En el cuadro de texto del chat escribe `/`. Aparece un menú con los comandos de tus extensiones:

- Sigue escribiendo para filtrar (`/res` muestra `/resumir`).
- Muévete con las **flechas** y elige con **Enter** o **Tab**. **Escape** cierra el menú.
- Escribe tu mensaje después del comando: `/resumir` y pega el texto.

Bajo el cuadro verás "Usará la skill …". Ese mensaje sigue la skill completa, sin importar el modelo que uses.

### 2. Sin comando: la IA decide

Las skills de tus extensiones están disponibles en todas tus conversaciones. May-O ve la lista (nombre y "cuándo usarla") y, si una sirve para lo que pides, la carga sola. En la respuesta verás **"Usó una skill"**.

Esto solo pasa con los modelos que **usan herramientas** (el selector de modelos lo indica). Con los demás, usa el comando.

## Skills en un proyecto

En la página de un proyecto, la tarjeta **Skills** te deja marcar las que siempre deben estar disponibles en sus conversaciones. Útil para skills muy específicas ("normas APA" solo en tu tesis).

## Preguntas frecuentes

**¿Puedo repetir un comando?** No dentro de una misma extensión. Si instalas una extensión con un comando que ya usabas, su skill se instala sin comando.

**Escribí `/` y no sale nada.** Solo aparecen las skills que tienen comando, de extensiones instaladas o tuyas (privadas o publicadas). Si desactivaste la extensión, actívala en su página.
