---
name: May-O
description: Many free models, one chat. A quiet black, dark-gray and white chat room where the conversation leads.
colors:
  ink: "#0a0a0a"
  paper: "#ffffff"
  graphite: "#5c5c5c"
  hairline: "#e2e2e2"
  wash: "#f3f3f3"
  shelf: "#f6f6f6"
  ink-dark: "#f2f2f2"
  paper-dark: "#0b0b0b"
  graphite-dark: "#a3a3a3"
  hairline-dark: "#2a2a2a"
  wash-dark: "#1a1a1a"
  shelf-dark: "#121212"
  alarm-dark: "#ff8a80"
  alarm: "#c42b1c"
  warning: "#9a5b00"
  warning-dark: "#f3c057"
  success: "#17803d"
  success-dark: "#6fd39a"
  info: "#1f5fd1"
  info-dark: "#8ab4ff"
typography:
  display:
    fontFamily: "Funnel Display, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  landing-display:
    fontFamily: "Funnel Display, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(3rem, 7vw, 4.5rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.01em"
    fontFeature: "'kern'"
  landing-headline:
    fontFamily: "Funnel Display, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 5vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  wordmark:
    fontFamily: "Funnel Display, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.55
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Funnel Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-reading:
    fontFamily: "Funnel Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Funnel Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.43
  caption:
    fontFamily: "Funnel Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
rounded:
  sm: "6px"
  md: "9px"
  lg: "12px"
  2xl: "20px"
  frame: "28px"
  full: "9999px"
spacing:
  hair: "2px"
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-send:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.full}"
    size: "40px"
  button-new-chat:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
  button-new-chat-hover:
    backgroundColor: "{colors.wash}"
  chat-item:
    backgroundColor: "transparent"
    textColor: "{colors.graphite}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  chat-item-active:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
  model-picker:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    height: "32px"
  model-mark:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    size: "20px"
  input-field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "8px 12px"
  composer:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.2xl}"
    padding: "8px"
  message-user:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.2xl}"
    padding: "10px 16px"
  sidebar:
    backgroundColor: "{colors.shelf}"
    width: "288px"
  landing-cta:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    height: "48px"
    padding: "0 24px"
  landing-cta-small:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: "36px"
    padding: "0 16px"
  landing-frame:
    backgroundColor: "{colors.shelf}"
    rounded: "{rounded.frame}"
    padding: "12px"
  landing-frame-panel:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.2xl}"
    padding: "16px"
---

# Design System: May-O

## Overview

**Creative North Star: "The Quiet Room"**

May-O is a standard chat room, deliberately. A left sidebar holds the conversations and the key, a thin top bar holds the conversation title, and a single centered column holds the talk; the model, its reasoning effort and attachments live in the composer's toolbar, right where the person writes. People who use ChatGPT or Claude every day should know where everything is before they read a word; the product's difference is the model picker, not the layout. An earlier Swiss-poster grid was tried and rejected by the user as hard to understand, and nothing of it remains.

The world is achromatic: ink, paper, one dark gray for secondary text, and two near-white (or near-black) tints that separate the sidebar and the person's own messages from the page. There is no brand color. Hierarchy comes from weight, size and tint, never from hue. Corners are softly rounded (a 0.75rem base radius), borders are hairline, and depth is almost absent: one small soft shadow under the composer and the floating scroll button.

Theme is Sistema by default (follows the operating system) and can be forced to Claro or Oscuro from the tabs at the bottom of the sidebar (next-themes, `.dark` class on `<html>`, choice remembered in the browser). Both modes carry the same structure with inverted values; dark is the reference screenshot.

**Key Characteristics:**

- Category-standard chat layout: sidebar left, conversation centered, composer at the bottom.
- Black, dark gray and white only; the single non-neutral is the error red.
- One family in two cuts: Funnel Display for the wordmark, greeting and titles; Funnel Sans for everything else.
- Soft rounding (12px on controls, 20px on the composer and user message, full circles on icon buttons).
- Flat surfaces separated by tint and hairline borders; shadow only on the two floating controls.

## Colors

A strictly achromatic palette in two mirrored modes, with one reserved red for errors.

### Primary

- **Ink** (`ink` / `ink-dark`): all primary text, the round send and stop buttons, the keyboard focus outline, text selection background, and blockquote rules in answers. The only "action color" the system has.

### Neutral

- **Paper** (`paper` / `paper-dark`): the page, the composer, the "Nueva conversación" button and input fields inside the sidebar.
- **Graphite** (`graphite` / `graphite-dark`): secondary text: subtitles, placeholders, the model name above answers, inactive conversation titles, section labels, icon buttons at rest. Chosen to hold AA contrast in both modes.
- **Hairline** (`hairline` / `hairline-dark`): every border (sidebar edge, composer, inputs, code blocks, tables) and the scrollbar thumb.
- **Wash** (`wash` / `wash-dark`): the person's own message block, the active conversation, hover fills on list items and icon buttons, inline code.
- **Shelf** (`shelf` / `shelf-dark`): the sidebar background, one step off the page so the panel reads as furniture, not content.

### Error

- **Alarm** (`alarm` / `alarm-dark`): destructive and invalid states in the generated shadcn primitives only. Chat errors themselves render as a plain bordered notice in ink, not red.

### Named Rules

**The No Line Rule.** Borders are not a separation tool. The sidebar, composer, code frames, queue, notices, chips and dialog zones are told apart by tint; menus, popovers and dialogs float on a shadow (in dark mode, one tint lighter).

**The No Hue Rule.** Nothing on screen carries a hue except states, company logos and data series. Series: the `--series-1…8` tokens (validated for color blindness in both modes) tell models apart in the battle's chart and cards, always beside a name, legend or table, never on text or as decoration. States: red `destructive` (errors, delete actions and their confirm buttons), amber `warning` (file notices, a provider that failed, destructive confirmations), green `success` (saved), blue `info` (guidance such as "conecta un proveedor"); notices are a 10–12% tint of the color with the text and icon in the full color (`FormMessage`). Logos: the brand marks of AI providers (`src/components/brand-logo.tsx`, from `/public/logos`) and Google's G keep their corporate colors; single-color marks are painted with the text color. If a new surface needs emphasis, it gets ink, weight or a wash fill, never a brand color.

**The Tint Ladder Rule.** Separation is a three-step ladder: paper (content), shelf (sidebar), wash (the person's words, the active item, hover). Do not add a fourth tint.

## Typography

**Display Font:** Funnel Display (`--font-display`, Tailwind `font-heading`)
**Body Font:** Funnel Sans (`--font-body`, Tailwind `font-sans`), same family

**Character:** One family in two cuts. Funnel Display has small ink traps and a slightly condensed, confident rhythm that people remember as "the May-O look"; it is reserved for the wordmark, the empty-state greeting, auth titles, settings headings and dialog titles. Funnel Sans carries every label, message, field and button, so the product still reads as a calm tool. Hierarchy comes from weight, size and tint, never from mixing more families.

### Hierarchy

- **Display** (Funnel Display 600, 1.875rem rising to 3rem from `md`, tight tracking, balanced wrap): the empty-state greeting; auth titles at 2.25rem; the settings section heading at 1.5rem; dialog titles at 1.125rem.
- **Landing Display** (Funnel Display 600, 3rem rising to 3.75rem from `sm` and 4.5rem from `md`, 1.02 line height, -0.01em tracking, kerning on, balanced wrap): the landing hero headline only.
- **Landing Headline** (Funnel Display 600, 2.25rem rising to 3rem from `md` (3.75rem on the closing), 1.05 line height, -0.02em tracking, balanced wrap): every landing section heading. Row titles under them stay Funnel Sans 600 at 1.25rem.
- **Wordmark** (Funnel Display 600, 1.25rem, tight tracking): "May-O" in the sidebar, on auth pages and in the landing header and footer.
- **Body** (Funnel Sans 400, 1rem, 1.5): user messages, composer text, subtitles in graphite.
- **Body Reading** (Funnel Sans 400, 1rem, 1.625): assistant answers rendered as Markdown.
- **Label** (Funnel Sans 500, 0.875rem): buttons, conversation titles, inputs; the model picker at 600.
- **Caption** (Funnel Sans 500, 0.75rem, graphite): model names, section labels, disclaimers.

### Named Rules

**The Display Is a Signature Rule.** Funnel Display appears only where the product speaks as itself (wordmark, greeting, titles, landing headings and the call status line). Never in labels, buttons, data or message text.

## Layout

Full-viewport flex row (`100dvh`). On desktop (from 768px) the sidebar is a static 288px column with a hairline right border; the main area takes the rest. The main area stacks a 56px top bar (conversation title; menu and new-chat icons on mobile; padded 12px, 24px from `md`), the message scroller, and the composer.

The conversation is a centered column capped at 768px (48rem) with 16px side padding and 32px between messages. The empty state centers a 672px (42rem) block vertically: greeting, subtitle 12px below, composer 32px below that. With messages, the composer sits at the bottom of the same 768px column with a caption-size disclaimer beneath it.

On mobile the sidebar becomes an off-canvas panel sliding in from the left (200ms transform) over a 40% black backdrop, opened by a menu button in the top bar and closed by an X, the backdrop, or picking a conversation. The composer and messages keep the same column logic at full width.

Spacing steps observed: 2px between list items, 8px, 12px, 16px, 24px, 32px.

The landing (`/`) is a single scrolling page, not the chat shell: a sticky header, then full-width bands whose content sits in a 1152px (72rem) column with 16px side padding (24px from `md`). Sections breathe at 96px top and bottom (128px from `md`); bands alternate between paper and shelf to separate them, never a rule. Two-column sections split 5:7 (or 7:5) from 1024px with the copy vertically centered against the demo; below that everything stacks, copy first. 1024px is also where the signature section switches from a scroll-pinned stage to stacked panels.

## Elevation & Depth

Flat by default. Depth is carried by the tint ladder, not borders. Two in-page elements float and carry a small soft shadow: the composer and the round "Ir al final" button that appears when the person scrolls up. Overlays that open above the page (the model picker, the effort menu, the user menu, the settings dialog) carry the larger overlay shadow. The mobile sidebar overlays with a backdrop, not a shadow.

### Shadow Vocabulary

- **Float** (`box-shadow: 0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)`): composer and scroll-to-bottom button only.

### Named Rules

- **Overlay** (Tailwind `shadow-lg` / `shadow-md`): model picker popover, effort menu, dialogs.

**The Two Floaters Rule.** Inside the page, only controls that sit over or at the edge of the scrolling conversation get a shadow. Panels, list items and messages stay flat; overlays are the only other shadowed surfaces.

## Shapes

Soft, consistent rounding from one base radius (0.75rem) scaled by the theme: 6px on inline code, 9px on small icon buttons, 12px on buttons, list items, inputs, the model picker, popovers, code blocks and error notices, 20px on the composer and the user message block, full circles on the send, stop and scroll buttons. Borders are 1px hairline everywhere; the only heavier line is the 1px ink rule on answer blockquotes. Icons are Lucide line icons at 16 to 20px.

## Components

### Model mark (signature)

A small square (20px, 6px radius, hairline-ink border, paper fill) holding the provider's initial in 700 uppercase ("G" Google, "N" NVIDIA); the automatic model shows a Lucide shuffle icon instead. It signs every answer, prefixes the model picker and its rows (28px there), and stacks (16px, overlapping) beside each conversation in the sidebar to show which models answered it. The glyph sizes inside the mark (0.5rem to 0.75rem) belong to the mark, not the type ramp.

### Buttons

- **Send / Stop:** a 36px ink circle with a paper arrow-up icon; while the model is writing it becomes a stop button with a small filled square. Hover drops opacity to 85%; disabled sits at 25% opacity with a not-allowed cursor. Without a key the button stays enabled and opens the key dialog.
- **Nueva conversación:** full-width outlined button, paper fill, hairline border, 12px radius, plus icon, label type. Hover fills with wash. On mobile the top bar repeats it as an icon button.
- **Icon buttons (menu, close, attach, copy, regenerate):** borderless, graphite icon, 9 to 12px radius; hover fills wash and turns the icon ink.
- **Ir al final:** paper circle, hairline border, float shadow, arrow-down icon, centered 12px above the composer area; hover fills wash.
- **Suggestions:** full-radius hairline chips in graphite under the empty-state composer; hover darkens border and text. They send immediately.

### Composer

A 20px-radius box on the shelf tint (same as the sidebar), with no border and the float shadow, in three rows:

1. **Attachment tray** (only with files): 56px thumbnails for images, 56px-tall wash chips (icon, name, "PDF") for documents, each with a 20px ink remove circle on its corner. Up to 4 files, 5 MB each; images only when the model sees images.
2. **Textarea:** auto-growing (48px to 240px), 16px side padding. Enter sends, Shift+Enter breaks the line; pasting or dropping images attaches them. A graphite caption row appears under it for notices (model cannot see images, size limits).
3. **Toolbar:** attach (paperclip), a 16px hairline divider, the **model picker** (mark + 600-weight name + the three-bar effort meter in graphite when the model reasons + chevron, 32px tall, wash on hover/open), and the send button at the far right. The effort is chosen inside the model picker, so the toolbar stays light.

Focus draws no border or outline; the caret and the shelf tint are enough.

### Model picker (popover)

Opens as a centered dialog: a searchable command list (paper, hairline border, 12px radius, overlay shadow), "Recomendado" (Automático) first, then groups by provider. Each row: 28px mark, name in 500, and a graphite caption of traits ("262K contexto · Ve imágenes · Razona"); the selected row shows a check. A hairline footer counts the free models. Height follows the available space.

### Effort (inside the model picker)

Only for models that reason: a shelf band at the top of the picker, "Razonamiento de {modelo}" in caption graphite and a segmented radio group on paper (Bajo / Medio / Alto, each with its meter glyph; the chosen one on wash, ink), with the chosen level's hint below. It leaves room on the right for the dialog's close button.

### Composer "+" menu and permission mode

- **"+"** (ghost icon button): attach and screenshot, a separator, then two submenus in the same popover style: **Habilidades** (each skill with a book icon, name and its `/command` in graphite; "Administrar" and "Explorar" below a separator) and **Conectores** ("Explorar", "Administrar", then each connection with the shared switch), and **Agregar extensiones**. Links open the right section of the settings dialog.
- **Permission mode** (right side of the toolbar, only for models that use tools): ghost button with a shield (Manual, graphite) or a bolt (Automático, in the warning amber because it acts without asking); the menu has a caption label and two rows with icon, name, a graphite hint and a check on the current one.

### Settings dialog

Up to 56rem wide and 42rem tall. A 224px shelf rail with the "Configuración" title (Funnel Display) and two groups under caption labels (32px rows 1px apart, 85% ink at rest, the current one a paper chip with a faint shadow, a 10% ink chip in dark): **Configuración** (General, Personalización, Proveedores, Modelos, Uso, Control de datos; the session lives at the end of General) and **Personalizar** (Habilidades, Conectores, Extensiones). The marketplace sections show the page's own toolbar and views without the type tabs (the sidebar is the type); forms stay capped at 42rem. The content pane opens with a sticky paper header: the section name (Funnel Display 1.25rem) and one graphite line saying what the section is for. In Uso, "Gasto de este mes" comes first: a shelf card with the amount spent (1.5rem, tabular), the monthly limit's bar (ink, amber from 80%, red at 100%) and one hint line, the per-provider limits below it, then a "Poner un límite" disclosure (scope select, $ amount, Guardar). Modelos: the battle switch row, a shelf search field, then one disclosure per provider (paper logo tile, name, "12 de 40" in tabular graphite); opened, two ghost caption actions (Mostrar todos / Ocultar todos) and one row per model (name, graphite traits, switch), wash on hover. Switching sections fades the content in from 4px lower (300ms, house ease-out).

### Message actions

Under each message, a row of 32px ghost icon buttons (copy, read aloud, regenerate on answers; copy and edit on the person's own). Answers then show their figures in caption graphite with tabular numerals: a bolt and the speed ("49 tok/s"), a timer and the total time ("3.2 s"); hovering them opens a list on a wash tooltip (12px radius, overlay shadow, graphite labels, ink values in tabular figures): Empezó a escribir, Escribiendo, Tiempo total, Velocidad, Tokens escritos and Costo, always in dollars ("$0.00" when free; "Sin dato" when the provider does not report it). Answers saved before the measurement show nothing. Last, the short date in caption graphite with tabular figures (today "3:05 p. m.", this year "17 sept", older "5 ene 2025"; the full date on hover). On desktop the row appears when the pointer is over the message or focus is inside it; the latest answer's row and every row on mobile stay visible.

### Files and artifacts in the conversation

- **Sent files** (not images): the same row as an artifact card (`src/components/file-row.tsx`, the same component in the chat and the landing) and the same width (up to 576px), on the right: the two-sheet tile with a document icon, the name (500), "Documento · PDF" in caption graphite and a paper "Descargar" button that downloads at once (spinner while it fetches). No dialog and no viewer.
- **Artifact cards:** shelf rows (12px radius) with a small paper tile holding two stacked sheets (globe for pages, document icon for documents), the title (500) over "Código · HTML" / "Documento · MD" in caption graphite, and a paper "Descargar" button on the right (documents add a chevron: PDF, Word, Markdown). The row opens the side panel; the open one sits on wash. With two or more, a shelf "Descargar todo" button follows and downloads a .zip.

### AI Elements in the system

Every AI Elements piece wears the same tokens: shelf frames without borders and 12px radius, graphite secondary text, ink only for the active state. No zinc, no red.

- **Queue:** a shelf, 20px-radius box above the composer; caption row “N mensajes en cola”, hollow ring per item, remove on hover (always visible on mobile).
- **Context:** percentage + ring in graphite in the composer toolbar (desktop only); hover card with the progress bar, input/output/reasoning tokens and a shelf footer “Costo · Gratis”.
- **Speech Input + Mic Selector:** ghost mic icon button; while listening it becomes an ink circle with a stop square and soft ink pulse rings. The mic button and a small chevron (microphone picker) sit together in one wash pill so they read as one control.
- **Thinking trail** (rebuilt Chain of Thought): consecutive reasoning, tool calls and the question's files fold into one line per stretch of work, with no box. The line starts with May-O's mark, a 10px dot of the orb's blues (the orb's exception to the No Hue Rule) that breathes while working. While busy the line says the current step in ink ("Cargando la skill «Corregir»…"); when done, a graphite summary ("Leyó 1 archivo, pensó y usó 2 herramientas") with "· 1 falló" in the error red, never truncated. Opened, each step sits on a 1px hairline rail: a Lucide icon (or a dot for reasoning), past-tense natural language ("Leyó ejemplo.com", "Buscó «precios» en los documentos"), file chips on wash, the error text in red. Only connector (MCP) tools offer "Ver detalles": a shelf box with what they sent and received as readable fields, never raw JSON.
- **Tool approval:** shelf, 12px radius, shield icon, the fields it will send as a key/value list, and No / Sí, siempre / Sí (ink).
- **Inline Citation:** small full-radius wash badge with the domain after each link; hover card shows title and URL.
- **Sources:** “N fuentes” graphite trigger that opens a row of full-radius wash chips with each page's domain and a small arrow.
- **Code blocks** (`CodeFrame`, `src/components/code-frame.tsx`): one shelf surface, 12px radius, no inner card, no line numbers, no border. A 40px caption row inside the same surface: the language by name ("TypeScript", "Terminal", "HTML") in caption graphite on the left, a 28px ghost copy button on the right (check for 1.5 s after copying). Code in 13px mono, 1.7 line height, 16px side padding, Shiki highlighting (`@streamdown/code`: `github-light` / `github-dark`, the AI Elements and Streamdown default) with its background removed. A one-line shell command is a single row: graphite `$`, the command, copy. HTML adds a small Código / Vista previa segmented control to the caption row; the preview replaces the code inside the same surface (320px white iframe, 9px radius). Where the host already shows a title and copy (artifact panel, extension code), the frame is `bare`: no caption row.
- **Tables:** no frame. The table sits on the page: caption-size graphite headers, 1px hairline rules between rows, the first column flush with the text.
- **Voice mode (call):** in the composer toolbar, dictation (mic), “Hablar con la IA” (audio-lines) and the mic chevron sit together in one wash pill. Starting a call swaps the composer for a call panel in the same place (shelf, `rounded-3xl`, fades and slides up), so the conversation stays visible above: a 64px Persona (listening → thinking → speaking; asleep when muted or failing; tapping it interrupts while the AI is busy) next to a Funnel Display status line ("Te escucho", "Pensando…", "Hablando…", "Micrófono en pausa") and one caption (what it heard in ink; errors in the error red). Bottom row: paper chips on the left — language (globe, "Español · CO", dropdown with radio items), microphone (Mic Selector) and voice (Voice Selector: OpenAI / ElevenLabs with logos / Navegador groups, wash preview circles) —; on the right two 40px paper circles (mute, ink when muted; stop answer, filled square, disabled when idle) and the red "Terminar" pill (phone-off). Chips wrap on mobile. Outside a call, each answer's action row has a speaker button; while it reads, a shelf pill above the composer shows a small Persona, "Hablando…" and "Detener".
- **May-O orb** (`src/features/may-o`, replaces AI Elements' Persona): May-O's face and the one place the palette leaves black/gray/white. Default variant `plasma`: a sphere of energy lit from within — a brighter core, soft clouds of plasma and thin luminous veins that flow in slow spirals, a front and a back layer for depth, a faint gloss at the top left, a thin line of light on the rim with energy running along it and a soft, uneven halo. Its outline is not a perfect circle: it waves slowly, like a drop, and more when May-O speaks. Only blues, never black, white or cyan, normal blending. Dark theme: night body `#19288f`, main `#5b7ff5`, veins `#87a3ff` (a touch darker than periwinkle). Light theme (night blue read as black on white): brighter body `#3450d8`, same main, paler veins `#bccbff` so they still stand out. The scene follows next-themes' `dark` class live. Drawn by one shader, so the edge stays crisp and nothing shimmers from 24px to full screen; small orbs fill more of their box. States: idle (slow flow), listening (brighter; follows the mic level in a call), thinking (faster flow), speaking (flows faster, waves more and glows with the voice level), asleep (dim, almost still). Transitions ease; `prefers-reduced-motion` slows everything. Sizes: 112px above the greeting, 64px in the call panel, 32px beside “está pensando…”, 24px in the “Hablando…” pill. Variants `core` (rings and particles) and `sphere` (solid night-blue orb) remain available. Without WebGL: a CSS blue disc with a light-blue rim. Size via the `size` prop (px) or `className`.

### Conversation header

Left: the saved title (label, 500) and a “⋯” button that opens Renombrar / Eliminar (Eliminar in red, both with a small confirm dialog; the delete confirm button is red). Right: the context meter, a shelf pill with a progress ring, `12k / 200k` (graphite total) and the conversation cost after a faint divider; the cost reads `$0.00` in graphite until something is charged, then ink. Hover opens a card with the percentage, a thin ink bar, four shelf tiles (Entrada, Salida, Razonamiento, Toda la charla) and a shelf row with the conversation cost.

### Navigation

- **Sidebar:** shelf background, no border, 288px, four bands separated by air, never rules: the wordmark (56px row, like the top bar); the section rows; the scrolling lists; the user menu at the foot. The scrolling band fades out over its last 32px (`mask-image`) so the list slips under the profile instead of being cut.
- **Section rows** ("Nueva conversación", "Proyectos", "Batalla de modelos", and whatever joins later): 32px rows 1px apart, 16px Lucide icon + label, ink (the rest at 85%), no fill at rest; hover and the current page fill with wash. "Nueva conversación" is weight 500 and never marked current.
- **List groups** ("Tus proyectos", "Recientes"): a caption title in graphite with a small chevron that folds the group; actions (all projects, new project) sit on the right and appear on hover (always on mobile). A group with nothing in it is not drawn — no empty-state line.
- **Project row:** 32px; the folder icon turns into the expand chevron on hover (the same 24px button toggles the branch), name in graphite, "+" (new chat in the project) and "⋯" (Renombrar / Eliminar) on hover. Its chats hang below, indented 20px. While a chat is dragged, every project tints wash; the one under the pointer lifts to paper with the float shadow.
- **Conversation item:** a link to `/chat/<id>` with a “⋯” menu on hover (always visible on mobile), full-width, truncated title, label type, 12px radius, text aligned with the section icons (10px inset). Rest: graphite text. Hover: wash fill, ink text. Active: wash fill, ink text, 500 weight, `aria-current="page"`.
- **User menu:** 32px ink circle with the initials, name in 500 and a graphite caption (the email, or "Falta tu clave de OpenRouter"), up-down chevron; hover/open fills wash. Opens upward a dropdown the width of the button: email caption, Configuración, Personalización, Clave de OpenRouter, a separator and Cerrar sesión.
- **Empty list:** nothing; the section rows above already say where to start.

### Settings rows

Every section of the settings dialog is built from one anatomy (`setting-rows.tsx`), so a setting reads the same wherever it lives:

- **Group:** a 600-weight title and one caption line in graphite above a **card**: a 20px-radius shelf card whose rows are joined by a 2px seam of the dialog's paper (tint, never a line). Groups sit 32px apart.
- **Row:** name in 500 and an optional graphite hint on the left (an optional 32px paper icon or logo tile before them), the control on the right: a switch (the whole row is its label, saved on toggle), a value in graphite, a paper button, a paper select or a segmented control. On narrow screens the control wraps under the name.
- **Disclosure (accordion):** a row that opens downward to hold a form or a list. Closed, it shows the current value in graphite on the right ("Angel DM", "@angel", "Vacío", "3", or a status pill); opened, a text value hides (the field shows it) while a status pill stays. The chevron turns, the body grows with the house ease-out (300ms, grid rows + fade) and closed bodies are `inert`. Inside, fields and buttons sit on paper; lists drop their own frame and use wash on hover. Forms that save several fields at once stay mounted when closed so every field is sent.
- **Fields:** caption label (or screen-reader only inside a disclosure that already names it), 40px input with no border that darkens to wash on focus; shelf on the page, paper inside a row. Read-only values in graphite.
- **Segmented controls** (tema, esfuerzo): wash track, paper chip with a faint shadow for the chosen option (a 15% ink chip in dark, so it never looks sunk).
- **Results:** a tinted notice with a check or alert icon under the form. Primary buttons are ink, secondary are ghost or paper.
- **Destructive rows:** the action is a 10% `destructive` button on the right; confirming opens a warning-tinted row inside the same card with Cancelar and the solid red confirm.

Sections: **General** (Perfil: Nombre and Nombre de usuario as disclosures, Correo as a value row; Apariencia: Tema; Sesión: Salir). **Personalización** (Sobre ti and Cómo responde: one form of disclosures plus the default model select and the effort segmented control, saved together; Memoria: the switch saved on toggle and "Lo que recuerda" as a disclosure). **Proveedores** (the paid-models switch, then one disclosure per provider: logo tile, name, graphite description and a status pill; opened, the base URL for local servers, the key with show/hide, "Crear una clave", Conectar / Guardar cambios and a ghost Desconectar; **En tu navegador** rows with Descargar, progress and "Descargado"). **Control de datos** (Exportar e importar and Archivadas as disclosures, Imágenes and Documentos with their count, Borrar todas las conversaciones as a destructive row). On the desktop, Escritorio, Asistente and Instancia remota put each group's settings in the same shelf card.

### Auth pages

`/signin` and `/signup`: two panes on desktop. Left, on paper: the wordmark top-left, a 384px column centered vertically with a 2.25rem Funnel Display title, graphite subtitle, "Continuar con Google" (shelf button with the G), the caption "o con tu correo", the fields, an ink full-width submit and a graphite line linking to the other page; sign-up adds a required consent checkbox (ink accent) before the submit. No legal text under the form or the Google button. Right (from `lg`, inset 12px): a 28px-radius shelf frame with the plasma orb (up to 320px), a Funnel Display line "Muchos modelos, una sola conversación." over its lower edge, and three facts, each a 32px paper icon tile and a graphite line. On phones the frame is gone and a 56px orb sits above the title.

### Messages

- **User:** right-aligned wash block, 20px radius, 10px by 16px padding, max 85% of the column, pre-wrapped text. Attachments sit above it: 160px image tiles (20px radius) or hairline file chips.
- **Assistant:** no container. The **signature** (mark + model name in 600 + provider in graphite) sits above plain Markdown in body-reading type; code blocks and tables sit in Streamdown's shelf frame (12px outer, 9px inner radius), blockquotes with an ink left rule. Before the text: Task (files read) and Chain of Thought (reasoning); after it: Sources. Copy (and Regenerar on the last answer) icon buttons follow.
- **Relay:** when the answering model changes, a centered caption "Ahora responde <modelo>" between two hairlines marks the handoff.
- **Waiting:** the signature plus three pulsing graphite dots until the first token.
- **Error:** hairline-bordered 12px notice with an alert icon, the message in label type and a "Reintentar" button, `role="alert"`.

### Projects

- **List (`/projects`):** a shelf frame with paper cards (folder tile, Display name, graphite description, chat and file counts, relative date). Empty state: a shelf panel with three paper feature tiles and one ink button.
- **Detail (`/projects/<id>`):** left, the Display name with a "⋯" menu, the quick composer (a paper pill with the float shadow and the ink send circle; Enter opens the chat with the message sent) and the chat list; right, a shelf column of paper panel cards: Instrucciones, Documentos (drop zone, per-file state with a spinner or the red reason), Skills (square check rows) and Memoria (graphite text, editable).

### Extensions

- **Hub (`/extensions`):** one toolbar row — kind tabs (Skills · Conectores · Extensiones; the active one on wash, graphite counts), a hairline, the Mías / Descubrir segmented switch on shelf, then search (shelf field), one filters icon (a dot when a filter is on) and the ink **+ Agregar** menu (two-line items: title + graphite hint).
- **Cards:** paper on a shelf frame, 20px radius, no border; icon tile on wash, name in 500 with a badge or `/command` chip, two graphite lines, a caption meta line ("de May-O · Idiomas · 2 skills · ↓ 12"). The whole card is a link; the 32px round **+** (shelf, ink on hover) installs in one click and turns into an ink check when installed.
- **Featured:** a shelf panel with a graphite "Destacada · de May-O" caption, a Display name, the description, the ink **Agregar** button and the plasma `Orb` (148px) on the right that listens on hover. This is the page's only large element; there is no colored banner.
- **Status pills (`StatusPill`):** full-radius, caption size, a colored dot (or an icon) + label, tinted with the state tokens: **success** = active or ready (Conectada, Instalada, Activa, Conectado), **warning** = something is missing (Falta iniciar sesión, En revisión), **danger** = failed (Con error, Rechazada, No responde), **neutral** = nothing to flag (Oficial, Privada, Apagada, Sin conectar). A card that is already connected or installed swaps its round **+** for a success-tinted check.
- **Editor:** a Formulario / Código segmented switch; form sections are paper cards on a shelf frame; code is a monospace paper sheet. A sticky right column shows "Listo para guardar" (success tint) or the list of problems (destructive tint, monospace paths), the card preview and the ink **Guardar**.
- **Extension page:** icon tile, Display name, badge, meta line and actions; for the author, a shelf panel with the state, the review note (warning tint) and Editar / Publicar; Contenido / Código tabs, the code shown as a highlighted YAML block with copy.

### Tools in the chat

- **Tool call:** a shelf row inside the answer — Lucide icon, the tool's label, a caption state on the right (Usando…, Listo, Falló in red, No permitida) and a chevron that opens what it sent and received as monospace paper blocks.
- **Approval card:** a shelf block with a question icon, "¿Permites que use …?", what it will send, and three buttons: **No** (plain), **Sí, siempre** (plain, ink text) and **Sí** (ink). "Siempre" is remembered per tool and can be revoked in Extensiones → Conectores → Permisos.
- **Command menu:** typing a leading "/" opens a popover above the composer (paper, overlay shadow, 12px radius): rows with a book icon, the `/command` in 500 and its graphite hint; the active row on wash. Under the textarea, a caption "Usará la skill …".

### Landing

The public page (`src/features/landing`) speaks in the same room: the same tokens, the orb as the face, and replicas of the app built from the app's own pieces.

- **Header:** sticky, paper. On top, the experimental bar: a full-width 10% `warning` tint with a flask icon and one line in `warning` (caption on mobile, label from `sm`), "Fase experimental." in 600. Under it a 64px nav in the 1152px column: wordmark left, anchor links in the middle (graphite label, 12px radius, wash on hover; hidden below `md`), and on the right a ghost "Iniciar sesión" pill (graphite, wash on hover) next to the small CTA.
- **CTA:** one ink pill, one destination (`/chat`): "Probar el chat" with an arrow that nudges 2px right on hover; 85% opacity on hover, 98% scale on press. 36px tall with label type in the header; 48px with body type in the hero and the closing, where it sits beside a 48px ghost pill (graphite, wash on hover) for the secondary path.
- **Hero:** a large plasma orb (up to 500px, 92vw on phones) over a field of theme-ink points (`libs/field-scene.ts`: a slowly turning three.js point sphere in ink at 32% opacity on light and 45% on dark, never a hue, with slight pointer parallax); hovering the orb sets it to listening. Scrolling away shrinks the orb to 72% and opens the points. The Landing Display headline overlaps the orb's lower edge, then a graphite 1.125–1.25rem lead and the CTA pair.
- **Demo frame:** the replica container. A 28px-radius shelf frame with 12px padding holding 20px-radius paper panels; a caption row on top (icon + 500 label on the left, a graphite "…de ejemplo" tag on the right). The replicas are built from the chat's own pieces (`landing/components/demo-pieces.tsx`, with `ModelMark`, `ThinkingMark` and `EffortMeter` from the base): inside the frame, a paper panel holds the conversation (wash user block, the model signature, the answer and its action row with copy, read aloud, regenerate and the ⚡/⏱ figures) and ends in the real composer (shelf, 20px radius, float shadow; "+", the model trigger, the voice pill and the 36px send circle). The call replica shows the real call panel in place of the composer: shelf, 24px radius, a 56px orb, the Funnel Display status, the caption (what it hears, in ink), paper chips, the mute and stop circles and the red "Terminar" pill; the call replica carries the Funnel Display status, five 2px ink voice bars (`animate-voice-bar`: 4px to 18px, 0.9s, staggered 110ms; 4px at 30% opacity when silent), a transcript panel ("Tú" / "May-O" captions), paper chips and a muted "Terminar" pill (`destructive` text on its 10% tint).
- **Signature stage:** on desktop the section pins under the 100px header for 330vh of scroll; the chat and call replicas flank a 260px orb whose state follows the scroll (idle → listening → thinking → speaking → idle) with a graphite caption under it; the panels slide out from behind the orb on the first scroll. Below 1024px the replicas stack, each played by its own scroll, with a 180px orb and caption above the chat.
- **Model showcase:** the model picker as a shelf list (20px radius): rows with a 32px wash mark holding the brand logo, name in 500, graphite description, check on the active row; the active row is a paper chip. Beside it a shelf conversation with a paper user block, the relay line ("Ahora responde …" between hairlines) and the answer signed by the chosen model.
- **Timeline:** on a shelf band, an ordered list whose rows are separated by a hairline top rule: two columns, vertically centered: a 600 1.25rem title (1.5rem from `md`) with graphite text, and a paper 20px panel with a small piece of the app.
- **Status pill:** "Próximamente" on anything not built yet: full-radius 10% `info` tint, caption type in 500 `info`. Roadmap items are hairline-topped rows in two columns.
- **Surfaces map ("Un solo May-O, donde estés"):** on a shelf band, a centered heading over a 600px stage (from 1024px): the 260px plasma orb in the middle and five paper nodes around it (a miniature of each face on a shelf screen: browser, desktop window with the voice pill, terminal, server rows with the Telegram mark, a dashed phone with an info "Pronto" pill), each joined to the orb by a 1px hairline curve (dashed for the phone). The active node lifts (overlay shadow, 104%), its curve turns ink at 50% with a dot running from the orb to it; it cycles every 4.2s and pauses on hover or focus. Under the stage, one centered line (name in 600 + graphite text) with the ink action pill and a caption detail, swapped with the house blur fade. Below 1024px: the orb above a two-column grid of the same nodes.
- **Product sections (Escritorio, Terminal, Servidor, Más que un chat):** the same 5:7 / 7:5 split with replicas in the demo frame (paper frame on a shelf band, shelf frame on paper). The desktop voice replica is the HUD pill (orb + one line) under a "¿Confirmas?" overlay card; Work shows the trail rail, a mono terminal block (`❯`, "ok" in success) and the answer; the terminal replica is a mono session with "código 1" in destructive and "ok" in success; the server section stacks a paper `mayo serve` panel (success "En línea" pill, people tiles with ink initials) over a Telegram shelf chat (wash bubbles for the person, paper for the bot, ink "Sí" button). "Más que un chat" is a vertical tablist (wash on the selected row, its text unfolding) beside one frame that swaps the preview with the house blur fade. Channels are paper chips with the brand mark and a success "Disponible" or info "Próximamente" pill.
- **Download CTA:** "Descargar para escritorio" (download icon that nudges down on hover) links to the latest release; ghost beside "Probar el chat" in the hero and the closing, solid ink in the desktop section.
- **Closing:** a shelf band with the orb (up to 300px) in a closed point field, a Landing Headline over its lower edge, a graphite line and the CTA pair ("Crear cuenta" as the ghost).
- **Footer:** paper. A brand column (Funnel Display wordmark, the tagline in graphite, the contact email in ink and the city) and three link columns, Producto, Cuenta and Legal, under caption graphite headings (graphite links, ink on hover); 4 columns from `lg`, the brand over three columns from `sm`. Below, a 20px shelf strip in caption graphite: "© año May-O · Fase experimental" on the left and the data controller line (owner, city, email, Ley 1581 de 2012) on the right. The legal pages share it.
- **Motion:** `motion/react` with the exponential ease-out `cubic-bezier(0.16, 1, 0.3, 1)`. Entrances start from a visible state (blur 6–10px, 10–28px lower, 35% opacity at most hidden) and settle over 0.8–1.1s, so nothing is ever invisible if an animation fails. With `prefers-reduced-motion` every demo shows its finished state and nothing moves with the scroll.

**The Honest Replica Rule.** Every replica of the app on a public surface is built from the app's tokens and pieces, never a screenshot, and says what it is: a "de ejemplo" tag, an "Ejemplo…" caption, or "Concepto." for what does not exist yet.

### Desktop (Electron)

The desktop app is the same Quiet Room with real windows. Nothing in the tokens, the chat anatomy or the orb changes; what is added belongs to the operating system and is styled from the same palette. The page knows it runs on the desktop through `data-desktop` (`win32` / `darwin`) and `data-material` (`mica` / `none`) on `<html>`, set before paint by `DESKTOP_SCRIPT`; Tailwind variants `desktop:`, `win:`, `mac:` and `mica:` read them (`src/styles/globals.css`).

- **Title bar is the app's own top bar.** No system title bar. The 56px rows that already exist (the sidebar's wordmark row, the conversation header, `PageBar`, the artifact panel header and the sign-in header) carry `.window-drag` (the window moves from there; links, buttons and fields stay clickable) and `.window-inset-end` (room on the right). On Windows the native minimize / maximize / close buttons (Window Controls Overlay, 56px tall, transparent, symbols in ink for each theme, Snap Layouts on maximize) sit over the right end of that bar; on macOS the traffic lights sit in the sidebar's wordmark row (`.window-inset-start`, 88px). With an artifact open on wide windows, the panel's header is the one that leaves room.
- **Compact mode button:** a 32px ghost icon button (picture-in-picture; app-window when on, wash fill + ink while pressed) just left of the window buttons, with a tooltip "Modo compacto · siempre encima" and its shortcut (Ctrl+Shift+M). Compact mode makes the window 440×720 at the bottom right of the screen and always on top; the layout is the existing phone layout (sidebar off-canvas), and dialogs start below the title bar.
- **Experimental notice:** the full-width warning bar would sit under the window buttons, so on the desktop it becomes a warning `StatusPill` ("Experimental") beside the wordmark in the sidebar. The honesty stays; only the place changes.
- **Mica (Windows 11 22H2+):** the window is transparent behind the frame and the sidebar's shelf drops to 65% (`mica:md:bg-sidebar/65`), so the system material reads through the panel as furniture. The content column stays opaque paper. Mica, the window buttons and system menus follow the app theme (`nativeTheme.themeSource` from Configuración → General). Off-canvas (compact) the sidebar stays opaque because it floats over content. Without Mica nothing changes.
- **Quick launcher (`/quick`, own window):** a global shortcut (Alt+Space; Ctrl+Shift+Space when another app owns it) summons it over any app, centered at the top fifth of the screen under the pointer. One floating capsule (720px window, transparent around it): popover surface, 20px radius like the composer, the overlay shadow at a larger blur because it floats over arbitrary desktops (plus a 1px white/8% ring in dark, like native flyouts), a 36px plasma orb (idle; listening while there is text), the question in Funnel Sans 1.125rem, the 36px ink send circle; under it a shelf caption strip ("Se abre en una conversación nueva, con tu modelo predeterminado." and the Enter / Esc keys). Entrance `animate-summon`: from 35% opacity, 8px up, 98.5% scale and 6px blur to rest in 0.32s with the house ease-out. Enter opens `/chat?q=…` in the main window and sends it; Esc, a click outside the capsule or switching apps hides it.
- **Tray:** closing the window keeps May-O in the tray (the first time, a notice says how to summon it). Menu: Abrir May-O, Preguntar rápido (with its shortcut), Nueva conversación, Modo compacto (check), Salir de May-O.

- **Voice assistant HUD (`/hud`, own window):** a small pill at the bottom center of the screen under the pointer, over everything, letting clicks through except on itself. 40px tall, fully rounded, popover surface, a compact overlay shadow (plus the 1px white/8% ring in dark), `animate-summon`. Inside, one row: the 28px plasma orb (tap to talk or interrupt; it follows the voices through `assistant:levels`), **one line** of 13px text (what it heard in ink; "Te escucho" / "Entendiendo…" / "Pensando…" muted; the running tool's label; errors in destructive; the "¿Confirmas…?" question). While it speaks and after it finishes there is **no text**: the answer is heard, and one line would cut it; the pill shrinks to the orb and its bars and a live signal at the end: four 3px orb-blue bars that follow your voice or its voice, three breathing orb-blue dots while it understands or thinks, "sí · no" while confirming, and the reflex time when it finishes. Hovering swaps the signal for a × that silences it. It leaves 4 s after the turn ends. Subtle by size, never by hiding that it is working.
- **Chat | Work (desktop):** two spaces, like Codex. At the top of the sidebar (under the brand) a fully rounded segmented switch: a track of 6% ink, two 32px columns (Chat with a speech bubble, Work with a terminal, 16px icons, 500 weight) and a paper pill with a small shadow (a 15% ink pill in dark) that slides under the chosen space in 500ms with the house ease-out, while its icon grows to 110%; the other space stays graphite and turns ink on hover. The pill moves on tap, before the other page loads, and a new sidebar starts on the previous side so the slide is always seen; each space has its own sidebar. Work's sidebar: "Nueva conversación", "Mayo · voz" (mic), "Pulso", then "Proyectos" (folder rows like Chat's projects, `+` picks a folder with the native dialog; each project lists its conversations). A Work conversation's header shows the project as a ghost chip with a folder icon (opens the folder; on a new conversation it's a dropdown to switch project or add one), `/ title`, and a ghost "Deshacer" button (undo icon) that opens a dialog listing what will be restored, with notes for what can't be undone. No projects yet: a centered empty state (terminal icon tile, title, one paragraph, primary "Elegir carpeta").
- **Agent steps:** in the thinking trail each PC action reads like a person would say it ("Creó la carpeta Facturas", "Ejecutó npm test"). "Ver detalles" opens a terminal block (shelf tint, mono 12px, `❯` prompt, the command in ink, the output muted, "ok" or "código N" on the right; destructive tint for a failing code) or a diff (removed lines on a destructive 8% wash with −, added on a success 8% wash with +). The approval card asks in words ("¿Permites borrar Facturas?"), gives the reason in one muted line ("Va a la Papelera (se puede recuperar).") and shows the command or diff; "Sí, siempre" is not offered for what always asks.
- **Orb blue as a token:** `--color-orb` (`#5b7ff5`, the orb's main blue) is the only accent outside states, used for the assistant's live marks (HUD bars and dots, Pulso's bars and heatmap). Never for buttons or text.
- **Pulso (`/pulse`):** the assistant's own metrics, same page anatomy as Proyectos (`PageBar`, display title, shelf cards at 16px radius). Four stat tiles (Reflejo, Tiempo devuelto, Autonomía, Racha) with a one-line explanation each; turns per day as thin orb-blue bars with 4px tops and a hover readout above (no floating tooltip); the reflex split bar; a days × hours heatmap in one hue (orb blue in five steps over the shelf); "Oído fino" counts; ranked lists with thin bars. Empty state teaches how to wake it.

**The Native Chrome Rule.** On the desktop, window controls, menus and materials are the operating system's, tinted with the theme's ink, never redrawn. The app draws only what the system has no word for (the compact toggle, the quick launcher), and draws it with the existing pieces.

## Do's and Don'ts

### Do:

- **Do** keep the standard chat anatomy: sidebar with conversations on the left, one centered 768px column, composer at the bottom with the model, effort and attachments in its toolbar.
- **Do** express emphasis with ink, weight or the wash fill; keep secondary text graphite.
- **Do** use the 12px radius for controls and 20px for the composer and user messages; circles only for icon-only actions.
- **Do** define every new color as a token in `src/styles/globals.css` with a light and a dark value, and restyle generated shadcn / AI Elements components through those tokens.
- **Do** keep keyboard focus as the 2px ink outline with 3px offset.

### Don't:

- **Don't** reintroduce the rejected Swiss-grid world: no 12-column 3/9 split, numbered rows, model name as headline, sweep rules, bare-word actions or zero radius.
- **Don't** add a brand hue, gradient or colored accent; red is for errors in generated primitives only.
- **Don't** add shadows to panels, list items or messages; only the composer, the scroll button and overlays (popover, menu, dialog) cast one.
- **Don't** add a second theme control; the tabs in Configuración → General (Sistema / Claro / Oscuro) are the only one.
- **Don't** draw borders to separate surfaces. Use the tint ladder (paper, shelf, wash) and, for overlays, a shadow. Lines are reserved for content semantics: table rows, the blockquote rule, the Chain of Thought rail, the relay line and the rows of a landing list (timeline, roadmap).
