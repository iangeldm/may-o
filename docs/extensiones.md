# Extensiones

**Extensiones** es el lugar donde le sumas habilidades a May-O. Vive en **Configuración** (menú de tu usuario, abajo del sidebar), en el grupo **Personalizar**:

- **Qué ver:** cada tipo es una sección: **Habilidades** (skills), **Conectores** (servidores MCP) y **Extensiones** (paquetes que juntan skills y servidores).
- **De dónde:** **Mías** (lo que está en tu cuenta) o **Descubrir** (lo que publica la comunidad y May-O).
- Un **buscador**, el botón de **filtros** (ordenar por más instaladas o nuevas, y por categoría) y **+ Agregar**: crear una skill, conectar un servidor MCP, crear una extensión o pegar su código YAML.

En **Descubrir → Extensiones** verás una **destacada** con el orbe de May-O y secciones: **De May-O**, **Populares en la comunidad** y **Nuevas** (con "Mostrar todo"). El **+** de cada tarjeta la instala en un clic; si pide una clave, te lleva a su página para escribirla. En **Descubrir → Skills** y **Conectores** ves cada skill o servidor por separado, con la extensión de donde viene.

Una **extensión** reúne:

- **Skills:** instrucciones reutilizables, con un comando `/` opcional. Ver [skills.md](./skills.md).
- **Servidores MCP** (opcional): le dan herramientas a la IA (buscar, consultar una app, actuar).

Las extensiones **no ejecutan código**: solo traen instrucciones y direcciones de servidores.

## Crear una extensión

1. En **Configuración → Extensiones**, pulsa **+ Agregar → Crear extensión**.
2. Llénala con el **Formulario**:
   - **El plugin:** nombre, qué hace, categoría e ícono. En "Detalles técnicos" están el slug (su dirección), la versión y un sitio web opcional.
   - **Skills:** nombre, comando, "cuándo usarla" e instrucciones en Markdown. Usa **Vista previa** para ver cómo se leen. **Agregar skill** suma otra.
   - **Servidores MCP (opcional):** nombre, dirección `https://` y autenticación. Si pide clave, escribe cómo se le pide a quien la instale y **tu clave** (solo para tu cuenta; no se publica).
3. ¿Prefieres escribirla? Cambia a **Código (YAML)**: es la misma extensión en texto. Lo que cambias en una pestaña aparece en la otra.
4. A la derecha ves qué falta completar y cómo quedará la tarjeta. Cuando diga **Listo para guardar**, pulsa **Guardar**.

Al guardar, la extensión queda **Privada**: solo tú la ves y **ya funciona en tu cuenta**. Sus comandos `/` aparecen en el chat y sus servidores en Conexiones.

### Editar, desactivar y eliminar

En la página de tu extensión:

- **Editar** abre el editor con todo lo que tenía.
- **Desactivar** la quita de tu cuenta sin borrarla; **Activar** la vuelve a poner.
- El ícono de **papelera** la elimina (también de las cuentas que la instalaron).

## Publicarla para los demás

En la página de tu extensión pulsa **Publicar**. Pasa a **En revisión** y un administrador la revisa. Cuando la aprueba, queda **Publicada** y aparece en **Descubrir** para todos. Si la rechaza, verás la **nota de revisión**: corrige y pulsa **Enviar de nuevo**.

Si editas una extensión publicada, vuelve a **Privada** hasta que la publiques de nuevo. Quienes ya la instalaron conservan su versión; cuando la nueva se apruebe, verán **Actualizar**.

Sube la **versión** (por ejemplo de `1.0.0` a `1.1.0`) cada vez que publiques cambios.

## Instalar extensiones de otros

En **Descubrir**, busca por nombre (no importan las tildes) o filtra por categoría. Cada tarjeta dice qué trae ("2 skills · 1 servidor MCP") y cuántas veces se instaló.

Abre una extensión para ver todo antes de instalarla, en dos pestañas:

- **Contenido:** cada skill con sus instrucciones y cada servidor con su dirección.
- **Código:** la extensión completa en YAML, tal como la escribió su autor, con botón para copiar.

Pulsa **Instalar**. Si trae servidores con clave, te la pide (con un enlace para conseguirla si el autor lo dejó). Si ya usabas uno de sus comandos, esa skill se instala sin comando para no pisar la tuya.

**Desinstalar** borra de tu cuenta todo lo que agregó.

## Marcas

| Marca           | Significa                                        |
| --------------- | ------------------------------------------------ |
| **Oficial**     | La publicó May-O.                                |
| **Instalada**   | La tienes en tu cuenta.                          |
| **Privada**     | Es tuya y solo tú la ves.                        |
| **En revisión** | Es tuya y espera aprobación.                     |
| **Rechazada**   | Es tuya y no se aprobó (su página dice por qué). |

## Seguridad

- Una extensión nunca ejecuta código en May-O ni en tu equipo.
- Todo lo que trae, incluido su código, se ve antes de instalar.
- Las herramientas de sus servidores que pueden cambiar algo **te piden permiso** antes de usarse (con **No**, **Sí, siempre** o **Sí**). Cuándo preguntar se ajusta en cada conexión; ver [conexiones.md](./conexiones.md#permisos-tú-decides).
- Las claves se guardan en tu cuenta y solo el servidor de May-O las usa.

El formato completo, para quien escribe el YAML a mano, está en [plugins.md](./plugins.md).
