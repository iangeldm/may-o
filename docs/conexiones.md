# Herramientas y conexiones MCP

Con herramientas, May-O no solo responde: también **consulta y actúa**. Lee una página, busca en tus documentos o usa las apps que conectes.

## Antes de empezar: el modelo importa

Las herramientas solo funcionan con los modelos que saben usarlas. En el selector de modelos, busca **"Usa herramientas"** en la descripción de cada uno. Con un modelo que no las usa, el chat funciona normal pero sin herramientas.

## Herramientas que ya trae May-O

No hay que configurar nada. Si el modelo usa herramientas, May-O puede:

| Herramienta               | Qué hace                                                                    |
| ------------------------- | --------------------------------------------------------------------------- |
| **Leer una página**       | Si compartes un enlace o pides algo de una web pública, la lee.             |
| **Fecha y hora**          | Para preguntas como "¿qué día cae el viernes?" o "¿cuánto falta para…?".    |
| **Usar una skill**        | Carga una de tus [skills](./skills.md) cuando sirve.                        |
| **Buscar en documentos**  | En un proyecto, busca en sus documentos además de lo que ya encuentra sola. |
| **Guardar en la memoria** | En un proyecto, anota un dato en su memoria. **Te pide permiso** antes.     |

## Ver qué hizo

Cada herramienta usada aparece en la respuesta como una línea con su nombre y estado (**Usando…**, **Listo**, **Falló**). Ábrela para ver **lo que envió** y **lo que recibió**. Así sabes de dónde salió cada dato.

## Permisos: tú decides

Las herramientas que solo leen se usan directamente. Las que **pueden cambiar algo fuera del chat** (escribir, enviar, borrar) muestran primero una tarjeta:

> ¿Permites que use "…"?

Con lo que quiere enviar y tres botones:

- **No:** no la usa; la IA sigue sin ella.
- **Sí, siempre:** la usa y no vuelve a preguntar por **esa** herramienta.
- **Sí:** la usa solo esta vez.

Al responder, la IA sigue sola con tu decisión. Si escribiste otro mensaje mientras respondía, espera en la cola hasta que decidas.

Lo que dejaste en **Sí, siempre** aparece en **Extensiones → Mías → Conectores → Permisos**. Pulsa **Quitar** para que vuelva a preguntar.

Además, cada conexión decide **cuándo pedir permiso** (ver [Administrar tus conexiones](#administrar-tus-conexiones)). Esto vale igual para los servidores que agregas tú y los que trae una extensión.

En el **modo voz** no se ofrecen las herramientas que aún piden permiso, porque no hay dónde tocar el botón. Las que dejaste en "Sí, siempre" sí funcionan por voz.

## Conexiones MCP

> Las conexiones de esta pestaña son las que agregas tú directamente. Las [extensiones](./extensiones.md) también pueden traer servidores MCP; esos aparecen aquí con la marca **Extensión** y se quitan al desinstalarla.

MCP es un estándar abierto para darle herramientas a la IA. Muchos servicios ofrecen un **servidor MCP**; al conectarlo, sus herramientas quedan disponibles para May-O.

### Conectar un servidor

1. En el menú lateral, entra a **Extensiones** y elige **Mías → Conectores** (o **+ Agregar → Conectar servidor MCP**).
2. Pulsa **Nueva conexión** (o elige uno de los sugeridos si aún no tienes ninguna).
3. Completa:
   - **Nombre:** cómo lo verás, por ejemplo "DeepWiki".
   - **Dirección del servidor:** debe empezar con `https://`.
   - **Autenticación:**
     - **Sin clave:** servidores públicos.
     - **Token (Bearer):** pega el token que te da el servicio.
     - **Header propio:** escribe el nombre del header (por ejemplo `X-Api-Key`) y la clave.
4. Pulsa **Guardar y conectar**. May-O se conecta, pide la lista de herramientas y la guarda.

### Para probar sin configurar nada

Estos servidores son públicos y no piden clave:

- **DeepWiki** (`https://mcp.deepwiki.com/mcp`): pregunta por cualquier repositorio público de GitHub.
- **Context7** (`https://mcp.context7.com/mcp`): documentación al día de librerías y frameworks.

### Administrar tus conexiones

Cada conexión muestra cuántas herramientas tiene y cuándo se probó. Ábrela para elegir **cuándo pedir permiso**:

| Opción                  | Qué hace                                                                     |
| ----------------------- | ---------------------------------------------------------------------------- |
| **Solo si cambia algo** | Por defecto. Pregunta solo por las herramientas que no dicen ser de lectura. |
| **Siempre**             | Pregunta antes de cada herramienta, aunque solo lea.                         |
| **Nunca**               | No pregunta. Úsalo solo con servidores en los que confías del todo.          |

Debajo ves sus herramientas con lo que pasará al usarlas: **Solo lee**, **Pide permiso** o **Sin permiso** (con "Nunca").

Además puedes:

- **Probar conexión:** vuelve a conectarse y actualiza sus herramientas (útil si el servicio agregó nuevas).
- **Editar:** cambia nombre, dirección o clave. Deja la clave vacía para conservar la guardada.
- **Apagar:** con el interruptor; sus herramientas dejan de ofrecerse, pero la conexión se guarda.
- **Eliminar:** borra la conexión y su clave.

### Seguridad

- Tus claves se guardan en tu cuenta. Solo el servidor de May-O las usa; nunca vuelven a tu navegador (en pantalla ves solo los últimos 4 caracteres).
- May-O solo se conecta a servidores **públicos** por **https** y no sigue redirecciones. No es posible usar una conexión para llegar a redes internas.
- Un servidor puede decir que una herramienta "solo lee". Si no lo dice, May-O asume que puede cambiar cosas y te pide permiso (salvo que elijas "Nunca" o "Sí, siempre").

## Problemas frecuentes

| Mensaje                                    | Qué hacer                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| "El servidor rechazó la clave"             | Revisa el token o la clave y el tipo de autenticación.                            |
| "El servidor tardó demasiado en responder" | Intenta **Probar conexión** más tarde.                                            |
| "El servidor redirige a otra dirección"    | Usa la dirección final que te da el servicio.                                     |
| "Solo se permiten servidores públicos"     | La dirección apunta a una red local o interna; usa la dirección pública.          |
| La IA no usa ninguna herramienta           | Elige un modelo que diga "Usa herramientas" y revisa que la conexión esté activa. |

Hasta 10 conexiones por cuenta.
