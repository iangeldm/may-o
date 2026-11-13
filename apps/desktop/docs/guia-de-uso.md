# May-O Desktop: todo lo que puede hacer

Guía de cada funcionalidad del escritorio (`apps/desktop`) con qué hace y cómo
probarla a mano. Está al día con la versión 0.5.0 más lo que hay en
`[Unreleased]` del `CHANGELOG.md` del escritorio (navegador avanzado con tu
Chrome y voces locales con Piper).

> Lo técnico (archivos, IPC, arquitectura) vive en `apps/desktop/AGENTS.md`.
> Aquí solo va lo que ve y hace quien usa la app.

## Índice

1. [Antes de empezar](#1-antes-de-empezar)
2. [La ventana de escritorio](#2-la-ventana-de-escritorio)
3. [Chat (el espacio de la cuenta)](#3-chat-el-espacio-de-la-cuenta)
4. [Voz dentro de la app](#4-voz-dentro-de-la-app)
5. [El asistente de voz «Hey Mayo»](#5-el-asistente-de-voz-hey-mayo)
6. [Acciones del computador](#6-acciones-del-computador)
7. [El navegador de Mayo](#7-el-navegador-de-mayo)
8. [Work: el agente del PC](#8-work-el-agente-del-pc)
9. [Work como entorno de código](#9-work-como-entorno-de-código)
10. [Memoria, skills y trabajos programados](#10-memoria-skills-y-trabajos-programados)
11. [Modelos y claves en este equipo](#11-modelos-y-claves-en-este-equipo)
12. [Conectores y servidores MCP locales](#12-conectores-y-servidores-mcp-locales)
13. [Instancia remota (tu servidor)](#13-instancia-remota-tu-servidor)
14. [Pulso](#14-pulso)
15. [Diagnóstico, registros y actualizaciones](#15-diagnóstico-registros-y-actualizaciones)
16. [Seguridad: lo que Mayo nunca hace solo](#16-seguridad-lo-que-mayo-nunca-hace-solo)
17. [Límites conocidos](#17-límites-conocidos)
18. [Anexos: atajos y archivos](#18-anexos-atajos-y-archivos)

---

## 1. Antes de empezar

### Abrir la app

- **En desarrollo:** desde la raíz del monorepo, `pnpm install` y luego
  `pnpm dev:desktop` (Next en `127.0.0.1:47831` + la ventana de Electron).
- **Instalada:** el instalador de
  [`may-o-desktop-releases`](https://github.com/iangelmanuel/may-o-desktop-releases)
  (`.exe` en Windows, `.dmg` en Mac Apple Silicon, AppImage/`.deb` en Linux x64).

### Iniciar sesión

La app no tiene landing: abre en iniciar sesión o directo en el chat si ya hay
sesión. «Entrar con Google» se abre en tu navegador (Google rechaza ventanas
embebidas) y vuelve a la app por `mayo://auth/callback`.

**Cómo probarlo**

1. Abre la app sin sesión: debe mostrar `/signin`.
2. Pulsa «Entrar con Google»: se abre tu navegador del sistema.
3. Acepta: la app vuelve al frente con la sesión abierta en `/chat`.
4. Deja la app abierta más de una hora y navega: la sesión se renueva sola.

---

## 2. La ventana de escritorio

### Ventana propia y Mica

Sin barra de título del sistema: la barra superior de May-O hace de barra de
título y los botones de la ventana (con Snap Layouts en Windows) van encima, en
el color del tema. En Windows 11 el sidebar deja ver el material Mica.

**Cómo probarlo**

1. Arrastra la ventana desde la barra superior.
2. Pasa el ratón sobre el botón de maximizar (Windows 11): salen los Snap Layouts.
3. Cambia el tema (Configuración → General): los botones y el Mica lo siguen.

### Bandeja y cerrar a la bandeja

Cerrar la ventana deja a May-O en la bandeja (se puede cambiar en Configuración
→ Escritorio). Desde el icono de la bandeja se abre la app, el asistente y más.

**Cómo probarlo**

1. Cierra la ventana con la X: el icono queda en la bandeja.
2. Clic en el icono: la ventana vuelve.
3. Configuración → Escritorio → apaga «cerrar a la bandeja» y cierra: la app sale.

### Modo compacto

Deja la ventana pequeña, abajo a la derecha y (si quieres) siempre encima.

**Cómo probarlo**

1. Pulsa `Ctrl+Shift+M` (o el botón junto a los de la ventana).
2. La ventana se encoge a la esquina; vuelve a pulsar para salir.
3. Configuración → Escritorio → «compacto encima» decide si queda sobre las demás.

### Lanzador rápido (Alt+Espacio)

Desde cualquier app, una cápsula con el orbe; Enter abre la pregunta en una
conversación nueva del chat.

**Cómo probarlo**

1. Con May-O en la bandeja, abre otra app (el Bloc de notas).
2. Pulsa `Alt+Espacio`, escribe «¿qué hora es en Tokio?» y Enter.
3. May-O se abre con una conversación nueva respondiendo eso.

### Atajos de teclado (y cambiarlos)

Atajos de la app y globales (ver [anexo](#atajos)). Los globales (lanzador y
asistente) se cambian en Configuración → Escritorio con un grabador de teclas;
si la tecla está ocupada se queda la anterior.

**Cómo probarlo**

1. `Ctrl+/` abre la lista de atajos.
2. Configuración → Escritorio → atajos → graba otra combinación para el lanzador.
3. Pruébala desde otra app.

### Zoom

`Ctrl +` (también la tecla «+» del teclado en español o la del numérico),
`Ctrl -` y `Ctrl 0`. Funciona en todas las ventanas, también en el navegador de
Mayo.

### Arrancar con el sistema

May-O puede abrirse al iniciar sesión, visible o escondida en la bandeja
(Configuración → Escritorio).

**Cómo probarlo**

1. Activa «abrir al iniciar sesión» y «empezar escondida».
2. Cierra sesión de Windows y entra de nuevo: el icono aparece en la bandeja sin ventana.

### Una sola instancia y enlaces `mayo://`

Abrir la app dos veces trae al frente la que ya está. Los enlaces externos se
abren en el navegador del sistema.

---

## 3. Chat (el espacio de la cuenta)

Arriba del sidebar hay un switch **Chat | Work**. Chat es lo de tu cuenta
(guardado en May-O Server); funciona igual que la web.

### Conversar y elegir modelo

Modelo y esfuerzo de razonamiento en el selector del cuadro de texto.
Regenerar (con el mismo u otro modelo) guarda las respuestas anteriores con un
paginador «‹ 1/2 ›». Puedes editar un mensaje enviado.

**Cómo probarlo**

1. Escribe una pregunta y envíala; prueba `Esc` para detenerla.
2. En la respuesta, «Regenerar» → elige otro modelo: aparece «‹ 1/2 ›».
3. Pasa el ratón por tu mensaje → editar → cambia el texto y reenvía.

### Artefactos

Páginas, juegos o documentos largos se abren en un panel lateral con Vista
previa / Código. Se descargan como `.html`, PDF, Word o Markdown, o «Descargar
todo» en `.zip`.

**Cómo probarlo**

1. Pide «hazme un juego de la serpiente en HTML».
2. Mira el panel: el código se escribe en vivo y luego se activa la vista previa.
3. Descárgalo. Pide «un informe de una página sobre X» y descárgalo en PDF y Word.

### Adjuntos, comandos «/» y menú «+»

Adjunta archivos; «/» lista las skills; «+» enciende conectores y skills.

### Modo Manual / Automático del chat

El selector **Modo** decide si las herramientas que piden permiso preguntan
(Manual) o no (Automático).

### Buscar, fijar, archivar y mover

`Ctrl+K` busca en todas tus conversaciones. Desde el menú «⋯» de cada chat:
renombrar, fijar (sección «Fijadas»), archivar, mover a un proyecto (también
arrastrando) o borrar.

### Proyectos

Instrucciones compartidas, documentos (PDF/texto, citados como «[archivo ·
parte n]») y memoria propia del proyecto.

**Cómo probarlo**

1. Sidebar → nuevo proyecto → sube un PDF.
2. Pregunta algo que esté en el PDF: la respuesta cita el archivo y la parte.

### Compartir un chat

«Compartir» da un enlace público de solo lectura en la web pública.

### Importar y exportar

Configuración → Control de datos: importa `conversations.json` de ChatGPT o
Claude y exporta tus chats en Markdown.

### Modelos del navegador

Modelos que se descargan y corren en la ventana (WebLLM), sin clave ni red.

### Batalla de IA

`/battle`: una pregunta a varios modelos a la vez con métricas en vivo, gráfica
y podio. No se guarda.

### Extensiones, habilidades y conectores

`/extensions` y Configuración → Personalizar (Habilidades, Conectores,
Extensiones × Mías / Descubrir).

### Memoria, uso y límites de gasto

Configuración → Personalización (memoria global que se reescribe sola) y → Uso
(gasto del mes por modelo y límites de gasto).

---

## 4. Voz dentro de la app

### Dictado con whisper local

Electron no trae reconocimiento de voz, así que el dictado usa whisper.cpp en
tu PC: sin internet ni claves. El modelo se descarga la primera vez.

**Cómo probarlo**

1. En el cuadro de texto, pulsa el micrófono.
2. Habla una frase: aparece el texto (la primera vez espera la descarga del modelo).

### Llamada de voz

Conversación hablada con el chat: escucha, responde en voz alta y sigue.

**Cómo probarlo**

1. Botón de llamada del cuadro de texto.
2. Habla; al terminar, May-O responde con voz. Interrúmpela hablando.

### Leer en voz alta

En cada respuesta, «Leer en voz alta» con barra de reproducción.

### Voces locales con Piper (nuevo)

En el selector de voces, el grupo «En este equipo» trae cuatro voces en español
(México, Argentina, España). Cada una se descarga una vez (60–115 MB) y luego
lee cada frase en menos de medio segundo, sin internet ni saldo. «Mayo» también
las usa. Solo Windows y Linux x64.

**Cómo probarlo**

1. Abre la llamada de voz → selector de voz → «En este equipo».
2. Elige una: se ve el progreso de la descarga.
3. Haz una pregunta: la respuesta se lee con esa voz. Desconecta internet y
   prueba «Leer en voz alta» en una respuesta vieja: sigue funcionando.
4. Configuración → Asistente → Voz → «Velocidad de la voz»: cambia el ritmo.

### Limpieza del micrófono

Cancelación de eco, supresión de ruido y volumen automático, con prueba de
nivel en Configuración → Escritorio.

### Transcripción con la tarjeta gráfica (NVIDIA)

Configuración → Asistente → Transcripción local → «Usar la tarjeta gráfica»
(solo aparece si hay GPU NVIDIA). Descarga la versión CUDA de whisper (~285 MB)
y transcribe unas 6 veces más rápido; si falla vuelve a la CPU. En Mac ya usa
Metal.

### Modelo de transcripción

Configuración → Asistente → Transcripción local: Rápido, Equilibrado (181 MB,
por defecto) o Preciso.

---

## 5. El asistente de voz «Hey Mayo»

Un asistente en segundo plano tipo Jarvis. Escucha con whisper local, responde
en voz alta y actúa en tu PC.

### Despertar por voz

Di «Mayo», «Hey Mayo» o «Eh Mayo», o todo de una: «Mayo, abre Spotify».

**Cómo probarlo**

1. Configuración → Asistente → Despertar → activa «Escuchar «Mayo» en segundo plano».
2. Minimiza May-O. Di «Mayo» y espera el sonido; luego «¿qué hora es?».
3. Di de una vez «Mayo, abre la calculadora».

### Detector ligero de «Mayo»

Antes de transcribir, un modelo pequeño (openWakeWord) escucha cada 80 ms si
sonó «Mayo». Solo esas frases pasan a whisper, así que la tele o una
conversación cerca ya no ponen a trabajar el procesador. Se apaga en
Configuración → Asistente → Despertar → «Detector ligero de «Mayo»» (vuelve a
revisar cada frase con whisper). La sensibilidad mueve también su umbral.

**Cómo probarlo**

1. Con el detector encendido, deja un video con voz sonando cerca un par de
   minutos: el Administrador de tareas casi no muestra actividad de
   `whisper-server`.
2. Di «Mayo» con el video sonando: despierta igual.

### Despertar con atajo

`Ctrl+Alt+Espacio` desde cualquier app (configurable), o desde la bandeja.

### La píldora (HUD)

Una cápsula discreta abajo (o arriba) al centro muestra lo que oye, lo que hace
y lo que dice. No bloquea clics. Configuración → Asistente → «Píldora y
sonidos»: mostrarla, dónde y los sonidos.

### Seguimiento sin repetir «Mayo»

Tras responder sigue escuchando unos segundos (8 por defecto; «Tiempos de
escucha»). «Para», «cállate» o «gracias» lo terminan.

**Cómo probarlo**

1. «Mayo, abre el bloc de notas». Sin decir «Mayo», sigue: «ahora escribe hola».
2. Di «gracias»: se apaga.

### Comandos propios de la voz

- «Mayo, modo dictado»: lo que dices se escribe en la ventana del frente.
  «Nueva línea» o «punto y aparte» saltan de renglón; «fin del dictado» (o
  20 segundos callado) termina.
- «Mayo, ¿qué estaba haciendo?»: te cuenta lo último de Work.
- «Mayo, olvida la conversación»: empieza de cero.
- «Repite»: dice otra vez lo último.
- «Más despacio» / «más rápido»: cambia la velocidad de la voz.

### Entiende mejor

- Frase a medias («abre la carpeta de…»): espera y junta los dos audios.
- Solo ruido o muletillas: pregunta «¿Cómo dijiste?».
- Vocabulario: whisper recibe tus apps instaladas, carpetas, lo último que se
  habló y tus palabras (Configuración → Asistente → «Palabras que debe entender»).

**Cómo probarlo**

1. Agrega una palabra rara (el nombre de tu proyecto) en «Palabras que debe entender».
2. «Mayo, abre visual studio code»: debe entenderlo aunque lo digas rápido.
3. Di «Mayo, abre la carpeta de…», pausa, «…descargas».

### Habla como persona

No lee código, rutas, comandos ni JSON. Lo que dice entre acciones es una frase
corta; las respuestas largas terminan con «El resto está en pantalla»; los
errores van en una frase (el detalle en la píldora); si tarda dice «Dame un
momento». Si el modelo falla, reintenta una vez con el modelo de tu cuenta.

### Confirmaciones habladas

Lo que pide permiso (cerrar una ventana, apagar, ejecutar un comando) lo
pregunta en voz alta: «¿Confirmas…?». Responde «sí» o «no».

### La conversación «Mayo · voz»

Todo lo que le pides por voz queda en Work → «Mayo · voz» (`/work/voz`), solo
en tu equipo, y recuerda lo reciente («ábrelo», «bórrala»). «Borrar
conversación» en su encabezado borra mensajes y copias de deshacer (Pulso se
queda).

### Modelo y carpeta del asistente

Configuración → Asistente → Modelo (solo modelos con herramientas) y «Carpeta
de trabajo por voz».

### Rutinas

Una frase («modo trabajo», «buenos días») que hace varios pasos: decir algo,
preguntar algo o una acción del PC (hasta 12 pasos).

**Cómo probarlo**

1. Configuración → Asistente → Rutinas → nueva.
2. Frase «modo trabajo»; pasos: abrir VS Code, abrir Spotify, decir «Listo, a trabajar».
3. Di «Mayo, modo trabajo».

### Resumen del día y avisos

Al desbloquear el equipo, un resumen hablado; aviso de batería baja.
Configuración → Asistente → «Por su cuenta».

**Cómo probarlo**

1. Activa «Resumen del día y avisos».
2. Bloquea el equipo (`Win+L`) y desbloquéalo: Mayo habla.

---

## 6. Acciones del computador

Herramientas `pc_*` que usan el asistente de voz y Work. Se piden en lenguaje
natural, por voz o escritas. Las que usan PowerShell son solo de Windows por
ahora.

### Abrir apps, páginas y carpetas

`pc_open_app`, `pc_find_apps`, `pc_open_url`, `pc_open_path`, `pc_known_folders`.

**Cómo probarlo:** «Mayo, abre Spotify», «abre youtube.com», «abre mis descargas».

### Buscar archivos

`pc_search_files`: por nombre en tus carpetas.

**Cómo probarlo:** «busca el PDF de la factura de septiembre».

### Música, volumen y brillo

`pc_media` (reproducir, pausar, siguiente), `pc_set_volume`, `pc_brightness`.

**Cómo probarlo:** «pausa la música», «sube el volumen al 40», «baja el brillo».

### Estado del equipo

`pc_system_info`: batería, memoria, disco, CPU.

**Cómo probarlo:** «¿cuánta batería me queda?».

### Portapapeles

`pc_clipboard_read`, `pc_clipboard_write`.

**Cómo probarlo:** copia un texto y di «léeme lo que copié».

### Capturas y mirar la pantalla

`pc_screenshot` guarda una captura; `pc_look` se la pasa al modelo para que vea
qué hay en pantalla.

**Cómo probarlo:** abre una página y pregunta «¿qué ves en mi pantalla?».

### Temporizadores, recordatorios y notificaciones

`pc_timer`, `pc_reminder`, `pc_list_reminders`, `pc_notify`.

**Cómo probarlo:** «pon un temporizador de 1 minuto», «recuérdame a las 5 llamar
a mamá», «¿qué recordatorios tengo?».

### Ventanas

`pc_windows` (listar), `pc_focus_window` (traer al frente), `pc_close_window`
(pide permiso), `pc_show_desktop`.

**Cómo probarlo:** «¿qué ventanas tengo abiertas?», «trae Chrome al frente»,
«cierra el bloc de notas» (pregunta).

### Escribir texto y atajos en la app de enfrente

`pc_type_text` (pega con Ctrl+V y restaura tu portapapeles), `pc_press_keys`
(lista cerrada de teclas; nunca Alt+F4).

**Cómo probarlo:** abre el Bloc de notas y di «escribe una lista de compras».

### Configuración de Windows

`pc_open_settings`: abre páginas de Configuración (Bluetooth, pantalla, sonido…).

**Cómo probarlo:** «abre la configuración de Bluetooth».

### Energía, papelera y bloquear

`pc_lock`, `pc_power` (suspender/reiniciar/apagar, pide permiso),
`pc_empty_recycle_bin` (pide permiso).

**Cómo probarlo:** «bloquea el equipo». «Vacía la papelera» → responde «no».

### Buscar en internet

`web_search` (DuckDuckGo) y lectura de páginas.

**Cómo probarlo:** «¿qué pasó hoy en las noticias de tecnología?».

---

## 7. El navegador de Mayo

Una ventana de navegador propia que Mayo maneja (o tu Chrome real, si lo
permites). Herramientas `browser_*`.

### Abrirlo tú para iniciar sesión

Configuración → Escritorio → «Navegador de Mayo» (también en el sidebar de Chat
y Work). Dirección libre o atajos a Google, Microsoft, GitHub y WhatsApp. Las
sesiones quedan en su perfil y Mayo las usa después (Mayo nunca escribe
contraseñas).

**Cómo probarlo**

1. Sidebar → «Navegador de Mayo» → WhatsApp → escanea el QR.
2. Cierra la ventana. Pide «Mayo, abre WhatsApp web en tu navegador»: ya tiene sesión.

### Navegar, leer, hacer clic y escribir

`browser_navigate`, `browser_snapshot` (numera los elementos), `browser_click`,
`browser_type`, `browser_scroll`, `browser_back`, `browser_wait`.

**Cómo probarlo:** en Work, «busca en Mercado Libre audífonos inalámbricos y
dime los 3 más baratos».

### Pestañas

`browser_tabs`, `browser_switch_tab`, `browser_close_tab`.

### Captura con números y clic en un punto

`browser_screenshot` dibuja el número de cada elemento sobre la imagen;
`browser_click_point` hace clic en un punto de la captura para lo que no tiene
número (mapas, gráficos, lienzos).

**Cómo probarlo:** «abre Google Maps, busca Bogotá y haz clic en el centro del
mapa».

### Consola y diálogos de la página

`browser_console` muestra errores de JavaScript, avisos y recursos que fallaron.
Los `alert` se aceptan solos; un `confirm` o «¿salir de la página?» espera a
que Mayo lo responda con `browser_dialog`.

**Cómo probarlo:** en Work, «abre http://localhost:3000 y dime si hay errores en
la consola» (con la web corriendo).

### Conectarse a tu Chrome (nuevo)

Con `browser_connect` (siempre con tu permiso) Mayo usa tu Chrome, Edge o Brave
con tus sesiones. Lee y maneja tus pestañas, pero abre las suyas en una ventana
aparte y solo cierra esas. «Vuelve al navegador de Mayo» lo desconecta.

**Cómo probarlo**

1. En Chrome (144+), abre `chrome://inspect/#remote-debugging` y activa la depuración remota.
2. En Work: «conéctate a mi Chrome y dime qué pestañas tengo». Aprueba la tarjeta.
3. Chrome muestra un aviso para permitir la conexión: acéptalo (hay 60 s).
4. «Vuelve al navegador de Mayo».

### Lo que el navegador nunca hace

No escribe en campos de contraseña ni de tarjeta. Botones que parecen pagar,
enviar o borrar piden tu confirmación (también en voz). Sin cámara, micrófono
ni ubicación.

---

## 8. Work: el agente del PC

El otro lado del switch. Como Codex: cada conversación vive en un **proyecto**
= una carpeta de tu equipo. Todo (proyectos, conversaciones, historial, deshacer)
se guarda solo en tu PC (`mayo.db`, SQLite).

### Primer proyecto y conversaciones

**Cómo probarlo**

1. Switch → Work. La primera vez pide elegir una carpeta.
2. Elige una carpeta de pruebas (vacía). Escribe «crea un README con una lista de tareas».
3. El archivo aparece en la carpeta. Crea otra conversación en el mismo proyecto.

### Qué puede hacer el agente

Crear, leer (también imágenes), editar, mover, copiar y borrar archivos (lo
borrado va a la Papelera), buscar por nombre y contenido, ejecutar comandos
(PowerShell en Windows, tu zsh/bash en Mac/Linux), procesos largos (servidores),
revisar y cerrar programas, info del equipo, mirar la pantalla, el navegador y
las acciones del PC. Las salidas grandes van a disco y lee solo lo necesario.

### Perfiles: Código, Asistente, Estudio

Se eligen solos o con `/code`, `/assistant`, `/study` (o «Mayo, modo estudio»).

### Modos: Manual, Automático y Plan

Selector **Modo** del cuadro de texto.

- **Manual:** pide permiso para comandos normales y lo de fuera de la carpeta.
- **Automático:** trabaja solo (lo peligroso igual pregunta).
- **Plan:** solo investiga y presenta un plan; eliges ejecutarlo en Automático o
  Manual, o pides cambios.

**Cómo probarlo**

1. Modo Plan: «agrega tests al proyecto». Revisa el plan → «Ejecutar en Manual».
2. Aprueba o rechaza cada paso.

### Permisos y la tarjeta de aprobación

Base: leer libre (secretos preguntan); escribir dentro de la carpeta libre,
fuera pregunta; crear algo nuevo en Escritorio/Documentos/Descargas/Imágenes/
Música/Videos libre; borrar siempre pregunta; comandos de solo lectura libres,
normales preguntan en Manual, peligrosos y matar procesos siempre preguntan.

La tarjeta tiene **No**, **No, mejor…** (le dices por qué o qué hacer), **Sí** y
**Sí, siempre** (en comandos guarda una regla por prefijo, p. ej. `git commit *`).
Tres rechazos detienen el turno. Valor inicial del modo en Configuración →
Escritorio.

**Cómo probarlo**

1. Modo Manual: «ejecuta `git status`» (libre) y luego «instala lodash con pnpm» (pregunta).
2. «No, mejor…» → «usa npm». El agente corrige.
3. «Borra el README»: pregunta siempre, y el archivo va a la Papelera.

### Reglas por proyecto (`mayo.config.json`)

En la raíz del proyecto, gana la última regla que coincide:

```json
{
  "permission": {
    "bash": { "*": "ask", "git status*": "allow", "rm *": "deny" },
    "edit": { "*": "allow", "*.env*": "ask" },
    "web_fetch": "allow"
  }
}
```

**Cómo probarlo:** crea el archivo con `"rm *": "deny"` y pide «borra x con rm».

### Encaminar mientras trabaja

Lo que escribes (o dices) mientras el agente trabaja le llega en su siguiente
paso, sin detenerlo.

**Cómo probarlo:** pide una tarea larga y, mientras corre, escribe «usa
TypeScript, no JavaScript».

### Lista de tareas y preguntas con opciones

El agente muestra su lista de tareas y puede hacerte preguntas con opciones (un
formulario en Work; de una en una por voz).

### Subagentes

Explorar, investigar y organizar; hasta 3 a la vez, también en segundo plano.
Configuración → Asistente → «Modelo de subagentes» para usar uno barato.

### Deshacer

Botón «Deshacer» del encabezado: devuelve archivos y carpetas a como estaban
antes de tu último pedido (los comandos no se deshacen y se avisa).

### Volver a un mensaje y bifurcar

En tus mensajes, «Volver aquí» quita ese mensaje y lo que siguió y, si quieres,
deja los archivos como estaban; tu texto vuelve al cuadro. En las respuestas,
«Bifurcar desde aquí» abre una conversación nueva con la historia hasta ahí.

**Cómo probarlo**

1. Pide dos cambios en dos mensajes.
2. En el primero, «Volver aquí» → marca restaurar archivos: el diálogo muestra qué vuelve.
3. En una respuesta, «Bifurcar desde aquí»: aparece «… · bifurcación».

### Actividad

`/actividad` (sidebar de Work): lo que hizo May-O (archivos y comandos) con fotos
del proyecto por turno para «Volver aquí» y «Rehacer» (shadow git, sin tocar tu
repo), y los trabajos programados.

### Contexto, costo y pasos por turno

Arriba se ven los tokens del contexto, entrada, salida, razonamiento y gasto.
Hasta 200 pasos por respuesta (Configuración → Asistente → «Pasos por turno»);
al llegar al límite resume y basta con escribir «sigue». `/compact` resume a mano.

### Compartir una conversación de Work

«⋯» → Compartir…: sube una copia y da un enlace público de solo lectura. Se ven
mensajes, razonamiento, artefactos y cada paso («Editó login.tsx»), nunca lo que
leyó o devolvió; las claves se tapan. Re-compartir actualiza la copia.

**Cómo probarlo:** comparte, abre el enlace en una ventana privada, deja de
compartir y recarga (ya no existe).

### Instrucciones del proyecto (`AGENTS.md`)

Lee `AGENTS.md` o `CLAUDE.md` del proyecto (y de subcarpetas al entrar en
ellas). `/init` escribe el `AGENTS.md`. Instrucciones globales en Configuración
→ Asistente.

---

## 9. Work como entorno de código

### Barra del proyecto

Encima del cuadro de texto: carpeta (abrir, copiar ruta, «Cambiar carpeta…»),
rama de git con commits por subir/bajar y cambios sin commit (+/−), al día
mientras el agente trabaja.

### «Abrir en…»

Abre la carpeta en VS Code, Cursor, Windsurf, Zed, Sublime, Windows Terminal,
PowerShell, Git Bash, GitHub Desktop o el Explorador, según lo instalado;
recuerda el último.

### Cambiar la carpeta de un proyecto

«⋯» del proyecto → «Cambiar carpeta…»: las conversaciones se quedan.

### Terminal integrada

Panel abajo con pestañas de consolas reales en la carpeta del proyecto. `Ctrl+J`
o el botón del encabezado; arrastra el borde para el alto. Las consolas siguen
vivas al cambiar de conversación. Es tuya: el agente no la ve.

**Cómo probarlo**

1. `Ctrl+J` → `pnpm --version`. Abre otra pestaña.
2. Cambia de conversación y vuelve: ves lo que escribiste.

### Panel de revisión

Botón del encabezado o los «+N −M» de la barra: los cambios sin commit con diff
por archivo, «Revertir» por bloque y por archivo (con confirmación; archivo
nuevo → Papelera), y pestaña Archivos con el árbol del proyecto. Necesita git.

**Cómo probarlo**

1. En un repo, pide al agente un cambio en dos partes de un archivo.
2. Abre la revisión → revierte solo un bloque.

### Worktrees

Antes del primer mensaje, en la barra: «Worktree aparte». El agente trabaja en
`~/.mayo/worktrees/…` con su rama `mayo/…` salida de tu último commit. El chip
«Worktree» → «Traer los cambios a…» (sin commit; si algo choca no cambia nada) o
«Quitar el worktree…».

**Cómo probarlo**

1. Conversación nueva en un repo con commits → «Worktree aparte».
2. Pide un cambio: tu carpeta no cambia; la terminal y la revisión siguen al worktree.
3. Chip → «Traer los cambios a…»: aparecen sin commit en tu carpeta.

### GitHub

Con `gh` instalado y con sesión: lee PR, issues, checks y diffs; con tu permiso
(también en Automático) sube la rama y abre un PR o comenta. `/pr` hace todo el
camino. `"github": false` en `desktop.json` lo apaga.

**Cómo probarlo:** en una rama con cambios, `/pr` → revisa título y texto en la
tarjeta → aprueba.

### Servidores de lenguaje

Tras cada edición el agente ve los errores de tipos y puede ir a la definición,
buscar referencias y símbolos. TypeScript incluido; Python, Go y Rust si tienes
Pyright/pylsp, gopls o rust-analyzer. `"lsp": false` lo apaga.

**Cómo probarlo:** en un proyecto TS, «cambia el tipo de retorno de X a string»
y mira que arregla los errores que salen.

### Formato tras editar

Cada archivo que toca pasa por el formateador del proyecto (Prettier, Biome,
Ruff, Black, gofmt). `"format": false` lo apaga.

### `apply_patch`

Con GPT-5 y Codex edita con parches de varios archivos y muestra el diff.

### Agentes y comandos propios

`.md` en `.mayo/agents/` y `.mayo/commands/` del proyecto (o de tu carpeta de
datos de Work).

```markdown
<!-- .mayo/commands/revisa.md -->

---

description: Revisa un archivo
argument-hint: [archivo]
---

Revisa $ARGUMENTS siguiendo @docs/estilo.md
```

```markdown
<!-- .mayo/agents/revisor.md -->

---

description: Revisa un cambio buscando errores
tools: [fs_read, fs_grep, fs_find]
---

Eres un revisor de código…
```

**Cómo probarlo:** crea `revisa.md`, escribe «/» en el cuadro → aparece
`/revisa` → `/revisa src/index.ts`.

---

## 10. Memoria, skills y trabajos programados

### Memoria local

`MEMORY.md` y `USER.md` en tu carpeta de Work. Cada 10 turnos un repaso en
segundo plano guarda preferencias o crea skills. Configuración → Asistente → «Lo
que aprendió».

**Cómo probarlo:** «recuerda que prefiero pnpm» → conversación nueva → «instala
zod».

### Skills locales, de proyecto y de la cuenta

Skills con archivos de apoyo (`references/`, `templates/`, `examples/`) que lee
solo cuando hace falta; `skill_search` busca entre todas. La skill oficial
**crear-skill** enseña a guardar procedimientos. Un curador archiva una vez al
día las que nadie usa.

**Cómo probarlo:** «guarda como skill cómo publico una versión del escritorio»
→ Configuración → Asistente → tus skills.

### Buscar en conversaciones pasadas

«¿Qué decidimos la semana pasada sobre X?»: busca en el historial de Work.

### Trabajos programados

«Cada lunes a las 8 resúmeme mis correos». Corren con May-O abierta o en la
bandeja y avisan con notificación o en voz (nada si no hay novedades). Se
gestionan en `/actividad`: correr ya, pausar, borrar.

**Cómo probarlo:** «en 2 minutos dime la hora en voz alta» → déjala en la
bandeja → espera.

---

## 11. Modelos y claves en este equipo

### Modelos locales

Ollama y LM Studio se detectan solos; llama.cpp, vLLM, LocalAI o «Otro
compatible con OpenAI» con su dirección. Configuración → Proveedores → «En tu
equipo». Solo para Work y la voz (el chat va por el servidor).

**Cómo probarlo:** con Ollama corriendo, ve a Proveedores → «En tu equipo» → en
Work elige ese modelo.

### Claves solo en este equipo

OpenRouter, OpenAI, Anthropic, Google, Groq, DeepSeek, Mistral y xAI, cifradas
con el almacén del sistema. Work y la voz llaman directo, sin contar para los
límites de la cuenta. Catálogo de models.dev con precio y contexto.

### Modelo de respaldo, auxiliar, de subagentes y revisor

Configuración → Asistente: respaldo si el principal falla antes de responder
(lo avisa), modelo auxiliar (para tareas de apoyo), modelo de subagentes y un
revisor opcional de comandos en Automático.

### Sin conexión

Con un modelo local, Work, la voz, la memoria y los trabajos programados siguen
sin internet; la sesión no se cierra.

**Cómo probarlo:** desconecta el wifi, abre Work con un modelo de Ollama y pide
algo.

### Caché del prompt con Claude

Con Anthropic u OpenRouter lo repetido se cobra a 0,1×; el costo mostrado ya lo
cuenta.

---

## 12. Conectores y servidores MCP locales

### Conectores de la cuenta (OAuth)

Configuración → Conectores. El inicio de sesión se abre en tu navegador y vuelve
por `mayo://mcp-oauth`. Google y Slack aparecen si el servidor los tiene
configurados.

### Servidores MCP locales (stdio)

Programas de tu equipo como conectores. Configuración → Asistente → «Servidores
MCP locales» → «Agregar servidor MCP». Ver [`conectores.md`](../../server/docs/conectores.md), paso 6.

**Cómo probarlo:** agrega `npx -y @modelcontextprotocol/server-filesystem
C:\ruta` y en Work pide «lista los archivos con el servidor de archivos».

---

## 13. Instancia remota (tu servidor)

Configuración → «Instancia remota»: tu servidor `mayo serve` con dirección y
token (cifrado), probar conexión, elegir modelo y «Conectar Telegram» (QR del
bot). En Work → «Tu servidor» hablas con su agente; todo queda allá.

**Cómo probarlo**

1. En otra terminal: `pnpm dev:cli` y `mayo serve` (puerto 4747).
2. Agrega `http://127.0.0.1:4747` y el token → «Probar».
3. Work → «Tu servidor» → escribe algo.

---

## 14. Pulso

`/pulse` (sidebar de Work): métricas del asistente, locales. Reflejo, tiempo
devuelto, autonomía, racha, turnos por día, ritmo, «oído fino» (despertares sin
pedido, cancelados, acciones fallidas), lo que más hace y lo que más le pides.

**Cómo probarlo:** usa «Mayo» unas veces y abre Pulso.

---

## 15. Diagnóstico, registros y actualizaciones

### Diagnóstico

Configuración → Escritorio → Diagnóstico: servidor local y puerto, May-O Server,
sesión, motor de voz, bases de Work, micrófono, disco y el final del registro.
«Copiar diagnóstico» oculta tu carpeta, tokens y claves.

### Pantalla de fallo de arranque

Si el servidor local no arranca: qué falló, «Reintentar», «Copiar diagnóstico»,
«Abrir registros», «Salir».

**Cómo probarlo:** ocupa el puerto 47831 con otro programa y abre la app.

### Datos y registros

Configuración → Escritorio: dónde están los datos, cuánto ocupan, abrir
carpetas y registros (`%APPDATA%\May-O\server.log`).

### Actualizaciones y novedades

Se actualiza sola desde `may-o-desktop-releases` (en Mac abre la página).
«Buscar actualizaciones» en Configuración → Escritorio. Al abrir una versión
nueva muestra sus notas; también en → Novedades.

---

## 16. Seguridad: lo que Mayo nunca hace solo

- Borrar siempre pregunta y va a la Papelera.
- Comandos peligrosos y matar procesos preguntan también en Automático; hay una
  lista de cosas que nunca hace.
- No lee ni escribe la carpeta de datos de May-O (ahí vive la sesión).
- Enlaces que apuntan afuera de la carpeta cuentan como afuera.
- Tras leer contenido de afuera (web, conectores, archivos externos), escribir,
  ejecutar, guardar memoria o crear skills pregunta.
- Sin nadie presente (trabajos programados), lo que pediría permiso se niega.
- Nunca escribe contraseñas ni tarjetas; pagar/enviar/borrar en páginas pregunta.
- La página no tiene acceso a Node ni a Electron; el instalador no lleva secretos.

---

## 17. Límites conocidos

- Mac y Linux: las acciones `pc_*` con PowerShell responden «Por ahora solo en
  Windows»; Work y la voz están poco probados ahí.
- Voces Piper: solo Windows y Linux x64.
- La palabra «Mayo» cuesta una pasada de whisper por frase corta (TV cerca = uso
  de CPU).
- Sin firma de código: SmartScreen en Windows; en Mac la actualización es manual.
- Sin builds para Mac Intel ni Linux ARM.

---

## 18. Anexos: atajos y archivos

### Atajos

| Atajo              | Qué hace              | Dónde  |
| ------------------ | --------------------- | ------ |
| `Alt+Espacio`      | Lanzador rápido       | Global |
| `Ctrl+Alt+Espacio` | Despertar a «Mayo»    | Global |
| `Ctrl+K`           | Buscar conversaciones | App    |
| `Ctrl+Shift+O`     | Nueva conversación    | App    |
| `Shift+Esc`        | Ir al cuadro de texto | App    |
| `Esc`              | Detener la respuesta  | App    |
| `Ctrl+/`           | Ver los atajos        | App    |
| `Ctrl+Shift+M`     | Modo compacto         | App    |
| `Ctrl+J`           | Terminal              | Work   |
| `Ctrl +` `-` `0`   | Zoom                  | Todas  |

En Mac, `Ctrl` es `⌘`.

### Comandos «/» de Work

`/code`, `/assistant`, `/study`, `/init`, `/compact`, `/pr` y los de
`.mayo/commands/`.

### Ajustes en `desktop.json`

`<userData>/desktop.json` (en Windows `%APPDATA%\May-O`). Casi todo se cambia
desde Configuración; estos solo a mano:

| Clave      | Valor   | Efecto                     |
| ---------- | ------- | -------------------------- |
| `"format"` | `false` | No formatear tras editar   |
| `"lsp"`    | `false` | Sin servidores de lenguaje |
| `"github"` | `false` | Sin herramientas de GitHub |

### Dónde vive cada cosa

| Qué                                   | Dónde                               |
| ------------------------------------- | ----------------------------------- |
| Proyectos y conversaciones de Work    | `<userData>/work/<usuario>/mayo.db` |
| Memoria, skills locales, deshacer     | `<userData>/work/<usuario>/…`       |
| Métricas de Pulso                     | `…/voice-turns.jsonl`               |
| Modelos de whisper y voces Piper      | `<userData>/models/`                |
| Claves de este equipo (cifradas)      | `<userData>/provider-keys.json`     |
| Servidores MCP locales                | `<userData>/mcp-local.json`         |
| Instancia remota (token cifrado)      | `<userData>/remote-instance.json`   |
| Capturas de `pc_look`                 | `<userData>/screens/`               |
| Worktrees                             | `~/.mayo/worktrees/`                |
| Registro del servidor local           | `<userData>/server.log`             |
| Chats, proyectos, extensiones, cuenta | May-O Server (la nube)              |
