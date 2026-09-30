# El formato de una extensión

Una extensión (internamente, un _plugin_) es un **manifiesto** en YAML o JSON que declara:

- **Skills:** instrucciones reutilizables. May-O las carga cuando sirven, o cuando la persona escribe su comando con `/`.
- **Servidores MCP:** servidores remotos que le dan herramientas a la IA (buscar, consultar una app, actuar).

Una extensión **no ejecuta código** en May-O. Por eso cualquiera puede crearla y es seguro instalarla. Para aparecer en **Descubrir** pasa por una revisión.

Esta guía es para quien escribe el YAML a mano. Con el formulario de **Configuración → Extensiones → + Agregar → Crear extensión** no hace falta: el editor genera este mismo YAML (pestaña **Código**). Cómo se usa todo en la app está en [extensiones.md](./extensiones.md).

## Del borrador a Descubrir

1. **Configuración → Extensiones → + Agregar → Crear extensión**. Llena el formulario o cambia a **Código (YAML)** y escríbela. A la derecha ves los errores en vivo y cómo quedará la tarjeta.
2. **Guardar** la deja **Privada**: funciona al instante en tu cuenta.
3. En su página, **Publicar** la envía a revisión. Si un administrador la aprueba, aparece en **Descubrir**; si la rechaza, verás su nota y podrás **Enviar de nuevo**.

Para publicar cambios, pulsa **Editar**, sube `version` y vuelve a publicarla.

## El manifiesto

```yaml
name: Traductor Pro # Nombre visible (2 a 40 caracteres)
slug: traductor-pro # Único: minúsculas, números y guiones (3 a 40)
version: 1.0.0 # Formato semver: mayor.menor.parche
description: Traduce textos cuidando el tono. # 10 a 300 caracteres
category: idiomas # Ver la lista abajo
icon: languages # Ver la lista abajo (opcional, por defecto sparkles)
homepage: https://ejemplo.com # Opcional

skills: # Hasta 10
  - name: Traducir # 2 a 40 caracteres
    command: traducir # Opcional: se usa como /traducir (2 a 24: a-z, 0-9, -)
    description: Traduce al idioma que pidas. # Cuándo usarla (la IA lo lee)
    instructions: | # Lo que debe hacer la IA (10 a 8000 caracteres)
      Traduce el texto al idioma que pida la persona…

mcp: # Hasta 5 servidores
  - name: DeepL
    url: https://ejemplo.com/mcp # Solo https:// y servidores públicos
    auth: bearer # none | bearer | header
    headerName: X-Api-Key # Solo si auth es header
    secretLabel: Clave de DeepL # Cómo se pide la clave al instalar
    secretUrl: https://ejemplo.com/claves # Dónde conseguirla
```

Una extensión debe traer al menos una skill o un servidor MCP.

**Categorías:** `productividad`, `escritura`, `idiomas`, `programacion`, `investigacion`, `educacion`, `negocios`, `datos`.

**Íconos:** `sparkles`, `pen`, `languages`, `code`, `search`, `globe`, `book`, `briefcase`, `graduation-cap`, `database`, `calendar`, `mail`, `chart`, `wrench`.

## Autocompletar en tu editor

El esquema del manifiesto está publicado en `/plugins/schema.json` de tu instalación de May-O. En VS Code, con la extensión de YAML, agrega esto en la primera línea del archivo:

```yaml
# yaml-language-server: $schema=https://<tu-may-o>/plugins/schema.json
```

## Qué pasa al instalar

- Las skills se copian a la cuenta de la persona. Si ya usaba ese comando, la skill se instala sin comando.
- Cada servidor MCP se agrega a sus **Conexiones**. Si pide clave, May-O la pide al instalar; la clave se guarda en su cuenta y nunca vuelve al navegador.
- Las herramientas que no se declaran de solo lectura (`readOnlyHint`) piden permiso antes de usarse.
- Desinstalar borra todo lo que la extensión agregó.

## Qué revisa un administrador

- Que las instrucciones hagan lo que dice la descripción: nada de pedir datos personales, ocultar información ni cambiar de tema.
- Que los servidores MCP sean los que dice la extensión y usen https.
- Que el nombre, la descripción y la categoría sean claros.

## Ejemplos

En [`plugins/examples/`](../plugins/examples) están las 13 extensiones oficiales (marketing, ventas, finanzas, operaciones, legal, diseño, ingeniería, aprender, lector de PDF, productividad, escritura, tutor de idiomas y DeepWiki). Úsalas como modelo: cada skill sigue un método claro, dice qué preguntar si falta información y entrega un formato fijo. Las de solo skills son, por ejemplo, `escritura.yaml` y `tutor-de-idiomas.yaml` y `deepwiki.yaml` (una skill y un servidor MCP). En la app, la pestaña **Código** de cualquier extensión muestra su YAML completo.
