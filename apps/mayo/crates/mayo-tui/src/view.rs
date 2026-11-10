//! Dibuja el estado. No decide nada: todo sale de [`App`].

use mayo_protocol::AgentState;
use ratatui::Frame;
use ratatui::layout::{Constraint, Layout, Position, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, BorderType, Borders, Clear, Paragraph};
use unicode_width::UnicodeWidthStr;

use crate::app::{App, Item, Picker, SlashCommand};
use crate::theme::Theme;
use crate::wrap::{truncate, wrap};

const SPINNER: &[&str] = &["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const COMPOSER_ROWS: usize = 6;
const SIDEBAR_WIDTH: u16 = 32;
/// Por debajo de este ancho el panel lateral no se muestra aunque esté activo.
const SIDEBAR_MIN_WIDTH: u16 = 100;

pub fn draw(frame: &mut Frame, app: &mut App) {
    let theme = app.theme;
    let area = frame.area();
    frame.render_widget(Block::new().style(Style::new().bg(theme.bg).fg(theme.fg)), area);

    let composer_width = usize::from(area.width.saturating_sub(4)).max(1);
    let (composer_lines, cursor) = app.composer.layout(composer_width);
    let composer_rows = composer_lines.len().clamp(1, COMPOSER_ROWS);
    let completions = if app.picker.is_none() { app.completions() } else { Vec::new() };

    let [header, body, popup, composer, status] = Layout::vertical([
        Constraint::Length(1),
        Constraint::Min(1),
        Constraint::Length(to_u16(completions.len().min(6))),
        Constraint::Length(to_u16(composer_rows + 2)),
        Constraint::Length(1),
    ])
    .areas(area);

    let (chat, side) = if app.sidebar && area.width >= SIDEBAR_MIN_WIDTH {
        let [chat, side] =
            Layout::horizontal([Constraint::Min(40), Constraint::Length(SIDEBAR_WIDTH)])
                .areas(body);
        (chat, Some(side))
    } else {
        (body, None)
    };

    draw_transcript(frame, app, chat);
    draw_header(frame, app, header);
    if let Some(side) = side {
        draw_sidebar(frame, app, side);
    }
    draw_completions(frame, &theme, &completions, app.completion, popup);
    draw_composer(frame, app, composer, &composer_lines, cursor);
    draw_status(frame, app, status);
    if let Some(picker) = &app.picker {
        draw_picker(frame, &theme, picker, app.now_ms, area);
    }
}

fn to_u16(value: usize) -> u16 {
    u16::try_from(value).unwrap_or(u16::MAX)
}

fn draw_header(frame: &mut Frame, app: &App, area: Rect) {
    let theme = app.theme;
    let mut spans = vec![
        Span::styled(" ● ", Style::new().fg(theme.accent)),
        Span::styled("mayo", Style::new().fg(theme.fg).add_modifier(Modifier::BOLD)),
    ];
    if let Some(title) = &app.title {
        let room = usize::from(area.width).saturating_sub(24);
        spans.push(Span::styled("  │  ", Style::new().fg(theme.faint)));
        spans.push(Span::styled(truncate(title, room), Style::new().fg(theme.muted)));
    }
    frame.render_widget(Paragraph::new(Line::from(spans)), area);
    if app.scroll_back > 0 {
        let hint = format!("↑ {} líneas · AvPág baja ", app.scroll_back);
        frame.render_widget(
            Paragraph::new(Line::styled(hint, Style::new().fg(theme.warning))).right_aligned(),
            area,
        );
    }
}

fn draw_transcript(frame: &mut Frame, app: &mut App, area: Rect) {
    let inner =
        Rect { x: area.x + 1, width: area.width.saturating_sub(2), y: area.y, height: area.height };
    let lines = transcript(app, usize::from(inner.width).max(1));
    let height = usize::from(inner.height);
    app.viewport = height;
    app.scroll_back = app.scroll_back.min(lines.len().saturating_sub(height));
    let start = lines.len().saturating_sub(height + app.scroll_back);
    let visible: Vec<Line> = lines.into_iter().skip(start).take(height).collect();
    frame.render_widget(Paragraph::new(visible), inner);
}

/// Toda la conversación en líneas ya cortadas al ancho.
fn transcript(app: &App, width: usize) -> Vec<Line<'static>> {
    let theme = app.theme;
    let mut lines = Vec::new();
    if app.items.is_empty() && app.live.is_none() {
        return welcome(app);
    }
    for item in &app.items {
        match item {
            Item::User(text) => {
                for (index, line) in
                    wrap(text, width.saturating_sub(2).max(1)).into_iter().enumerate()
                {
                    let mark = if index == 0 { "› " } else { "  " };
                    lines.push(Line::from(vec![
                        Span::styled(mark, Style::new().fg(theme.accent)),
                        Span::styled(line, Style::new().fg(theme.fg).add_modifier(Modifier::BOLD)),
                    ]));
                }
            }
            Item::Assistant { reasoning, text } => {
                if !reasoning.is_empty() {
                    let count = reasoning.lines().count();
                    lines.push(Line::styled(
                        format!("  ∴ pensó · {count} líneas"),
                        Style::new().fg(theme.faint),
                    ));
                }
                lines.extend(markdown(text, width, &theme));
            }
            Item::Notice(text) => {
                for line in wrap(text, width.saturating_sub(2).max(1)) {
                    lines.push(Line::styled(format!("  {line}"), Style::new().fg(theme.muted)));
                }
            }
            Item::Error(text) => {
                for (index, line) in
                    wrap(text, width.saturating_sub(4).max(1)).into_iter().enumerate()
                {
                    let mark = if index == 0 { "  ✗ " } else { "    " };
                    lines.push(Line::styled(format!("{mark}{line}"), Style::new().fg(theme.alarm)));
                }
            }
        }
        lines.push(Line::default());
    }
    if let Some(live) = &app.live {
        if !live.reasoning.is_empty() && live.text.is_empty() {
            lines.push(Line::styled("  ∴ pensando", Style::new().fg(theme.faint)));
            let thought = wrap(live.reasoning.trim_end(), width.saturating_sub(4).max(1));
            for line in thought.iter().skip(thought.len().saturating_sub(4)) {
                lines.push(Line::styled(
                    format!("    {line}"),
                    Style::new().fg(theme.faint).add_modifier(Modifier::ITALIC),
                ));
            }
        }
        lines.extend(markdown(&live.text, width, &theme));
        if let Some(retry) = &app.retry {
            lines.push(Line::styled(format!("  ↻ {retry}"), Style::new().fg(theme.warning)));
        } else if live.text.is_empty() && live.reasoning.is_empty() {
            let frame = SPINNER[app.spinner % SPINNER.len()];
            lines.push(Line::styled(
                format!("  {frame} {}…", state_label(app.state)),
                Style::new().fg(theme.muted),
            ));
        }
    }
    lines
}

fn welcome(app: &App) -> Vec<Line<'static>> {
    let theme = app.theme;
    let mut lines = vec![
        Line::default(),
        Line::from(vec![
            Span::styled("  ● ", Style::new().fg(theme.accent)),
            Span::styled("May-O", Style::new().fg(theme.fg).add_modifier(Modifier::BOLD)),
            Span::styled("  en tu terminal", Style::new().fg(theme.muted)),
        ]),
        Line::default(),
        Line::styled("  Escribe un mensaje y pulsa Enter.", Style::new().fg(theme.muted)),
        Line::styled(
            "  /  comandos   ·   Ctrl+B  panel   ·   Ctrl+C  salir",
            Style::new().fg(theme.faint),
        ),
    ];
    if app.model.is_none() {
        lines.push(Line::default());
        lines.push(Line::styled(
            "  Sin modelo: /model proveedor:modelo  (clave: mayo providers set <proveedor>)",
            Style::new().fg(theme.warning),
        ));
    }
    lines
}

/// Markdown mínimo: bloques de código, títulos y texto. Las listas y el
/// énfasis se dejan como vienen (se leen bien en texto plano).
fn markdown(text: &str, width: usize, theme: &Theme) -> Vec<Line<'static>> {
    let mut lines = Vec::new();
    let mut in_code = false;
    let room = width.saturating_sub(2).max(1);
    for raw in text.trim_end().split('\n') {
        let trimmed = raw.trim_start();
        if trimmed.starts_with("```") {
            in_code = !in_code;
            let language = trimmed.trim_start_matches('`').trim();
            let label = if in_code && !language.is_empty() {
                format!("  ┌─ {language}")
            } else if in_code {
                "  ┌─".to_owned()
            } else {
                "  └─".to_owned()
            };
            lines.push(Line::styled(label, Style::new().fg(theme.faint)));
            continue;
        }
        if in_code {
            for line in wrap(raw, room.saturating_sub(2).max(1)) {
                lines.push(Line::from(vec![
                    Span::styled("  │ ", Style::new().fg(theme.faint)),
                    Span::styled(line, Style::new().fg(theme.success)),
                ]));
            }
            continue;
        }
        let heading = trimmed.trim_start_matches('#');
        let level = trimmed.len() - heading.len();
        if (1..=6).contains(&level) && heading.starts_with(' ') {
            for line in wrap(heading.trim(), room) {
                lines.push(Line::styled(
                    format!("  {line}"),
                    Style::new().fg(theme.accent).add_modifier(Modifier::BOLD),
                ));
            }
            continue;
        }
        for line in wrap(raw, room) {
            lines.push(Line::styled(format!("  {line}"), Style::new().fg(theme.fg)));
        }
    }
    if text.trim().is_empty() {
        lines.clear();
    }
    lines
}

fn draw_completions(
    frame: &mut Frame,
    theme: &Theme,
    completions: &[SlashCommand],
    selected: usize,
    area: Rect,
) {
    let lines: Vec<Line> = completions
        .iter()
        .take(usize::from(area.height))
        .enumerate()
        .map(|(index, command)| {
            let usage = format!("  /{} {}", command.name, command.args);
            let line = Line::from(vec![
                Span::styled(format!("{usage:<28}"), Style::new().fg(theme.accent)),
                Span::styled(command.help, Style::new().fg(theme.muted)),
            ]);
            if index == selected { line.style(Style::new().bg(theme.selected)) } else { line }
        })
        .collect();
    frame.render_widget(Paragraph::new(lines), area);
}

fn draw_composer(
    frame: &mut Frame,
    app: &App,
    area: Rect,
    lines: &[String],
    cursor: (usize, usize),
) {
    let theme = app.theme;
    let border = if app.is_busy() { theme.faint } else { theme.accent };
    let block = Block::new()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::new().fg(border))
        .style(Style::new().bg(theme.surface));
    let inner = block.inner(area);
    frame.render_widget(block, area);
    let text_area = Rect { x: inner.x + 1, width: inner.width.saturating_sub(2), ..inner };

    if app.composer.is_empty() {
        let hint = if app.is_busy() {
            "Escribe para seguir cuando termine · Esc detiene"
        } else {
            "Escribe un mensaje…  ( / comandos )"
        };
        frame.render_widget(
            Paragraph::new(Line::styled(hint, Style::new().fg(theme.faint))),
            text_area,
        );
    } else {
        // Si hay más líneas que filas, se ve la ventana que contiene el cursor.
        let rows = usize::from(text_area.height).max(1);
        let offset = (cursor.0 + 1).saturating_sub(rows);
        let visible: Vec<Line> = lines
            .iter()
            .skip(offset)
            .take(rows)
            .map(|line| Line::styled(line.clone(), Style::new().fg(theme.fg)))
            .collect();
        frame.render_widget(Paragraph::new(visible), text_area);
    }
    if app.picker.is_none() {
        let rows = usize::from(text_area.height).max(1);
        let offset = (cursor.0 + 1).saturating_sub(rows);
        frame.set_cursor_position(Position::new(
            text_area.x + to_u16(cursor.1).min(text_area.width.saturating_sub(1)),
            text_area.y + to_u16(cursor.0 - offset),
        ));
    }
}

fn state_label(state: AgentState) -> &'static str {
    match state {
        AgentState::Idle => "listo",
        AgentState::Discovering => "reuniendo contexto",
        AgentState::Reasoning => "pensando",
        AgentState::AwaitingPermission => "espera tu permiso",
        AgentState::Executing => "ejecutando",
        AgentState::Retrying => "reintentando",
    }
}

/// 1234 → "1.2k".
fn compact(value: u64) -> String {
    #[allow(clippy::cast_precision_loss)]
    let float = value as f64;
    if value < 1000 {
        value.to_string()
    } else if value < 1_000_000 {
        format!("{:.1}k", float / 1000.0)
    } else {
        format!("{:.1}M", float / 1_000_000.0)
    }
}

fn draw_status(frame: &mut Frame, app: &App, area: Rect) {
    let theme = app.theme;
    let width = usize::from(area.width);
    let (mark, color) = match app.state {
        AgentState::Idle => ("●", theme.success),
        AgentState::Retrying => ("↻", theme.warning),
        AgentState::AwaitingPermission => ("?", theme.warning),
        _ => (SPINNER[app.spinner % SPINNER.len()], theme.accent),
    };
    let state = format!(" {mark} {}", state_label(app.state));
    let (provider, model) = match app.model.as_deref().map(|id| id.split_once(':')) {
        Some(Some((provider, model))) => (provider.to_owned(), model.to_owned()),
        Some(None) => ("openrouter".to_owned(), app.model.clone().unwrap_or_default()),
        None => (String::new(), "sin modelo".to_owned()),
    };

    // Lo de la derecha entra de más a menos importante mientras quepa.
    let mut right: Vec<String> = Vec::new();
    let mut used = state.width() + 3 + model.width();
    let mut candidates = Vec::new();
    if !app.total_usage.is_empty() {
        candidates.push(format!(
            "ctx {} · ↑{} ↓{}",
            compact(app.last_usage.context_tokens()),
            compact(app.total_usage.context_tokens()),
            compact(app.total_usage.output_tokens)
        ));
    }
    candidates.push(app.cwd_label.clone());
    if !provider.is_empty() {
        candidates.push(provider);
    }
    for candidate in candidates {
        if used + candidate.width() + 3 < width {
            used += candidate.width() + 3;
            right.push(candidate);
        }
    }
    right.reverse();

    let left = Line::from(vec![
        Span::styled(state, Style::new().fg(color)),
        Span::styled(" · ", Style::new().fg(theme.faint)),
        Span::styled(
            truncate(&model, width.saturating_sub(used - model.width()).max(8)),
            Style::new().fg(if app.model.is_some() { theme.fg } else { theme.warning }),
        ),
    ]);
    frame.render_widget(Paragraph::new(left), area);
    frame.render_widget(
        Paragraph::new(Line::styled(
            format!("{} ", right.join(" · ")),
            Style::new().fg(theme.muted),
        ))
        .right_aligned(),
        area,
    );
}

fn draw_sidebar(frame: &mut Frame, app: &App, area: Rect) {
    let theme = app.theme;
    let block = Block::new().borders(Borders::LEFT).border_style(Style::new().fg(theme.faint));
    let inner = block.inner(area);
    frame.render_widget(block, area);
    let [files, context] =
        Layout::vertical([Constraint::Min(3), Constraint::Length(6)]).areas(inner);
    let room = usize::from(inner.width).saturating_sub(4).max(1);
    let title = |text: &str| {
        Line::styled(format!(" {text}"), Style::new().fg(theme.muted).add_modifier(Modifier::BOLD))
    };

    let mut lines = vec![title("Archivos")];
    let rows = usize::from(files.height).saturating_sub(1);
    let hidden = app.files.len().saturating_sub(rows);
    let shown = if hidden > 0 { rows.saturating_sub(1) } else { rows };
    for entry in app.files.iter().take(shown) {
        let (mark, color) = if entry.is_dir { ("▸ ", theme.accent) } else { ("  ", theme.fg) };
        let name = if entry.is_dir { format!("{}/", entry.name) } else { entry.name.clone() };
        lines.push(Line::from(vec![
            Span::styled(format!(" {mark}"), Style::new().fg(theme.faint)),
            Span::styled(truncate(&name, room), Style::new().fg(color)),
        ]));
    }
    if hidden > 0 {
        let more = app.files.len() - shown;
        lines.push(Line::styled(format!("   … {more} más"), Style::new().fg(theme.faint)));
    }
    if app.files.is_empty() {
        lines.push(Line::styled("   (vacía)", Style::new().fg(theme.faint)));
    }
    frame.render_widget(Paragraph::new(lines), files);

    let messages = app
        .items
        .iter()
        .filter(|item| matches!(item, Item::User(_) | Item::Assistant { .. }))
        .count();
    let row = |label: &str, value: String| {
        Line::from(vec![
            Span::styled(format!("   {label:<10}"), Style::new().fg(theme.faint)),
            Span::styled(
                truncate(&value, room.saturating_sub(10).max(1)),
                Style::new().fg(theme.fg),
            ),
        ])
    };
    frame.render_widget(
        Paragraph::new(vec![
            title("Contexto"),
            row("carpeta", app.cwd_label.clone()),
            row("mensajes", messages.to_string()),
            row("contexto", format!("{} tokens", compact(app.last_usage.context_tokens()))),
            row("salida", format!("{} tokens", compact(app.total_usage.output_tokens))),
        ]),
        context,
    );
}

/// "hace 3 h" a partir de dos marcas en milisegundos.
fn age(now_ms: i64, then_ms: i64) -> String {
    let minutes = (now_ms - then_ms).max(0) / 60_000;
    match minutes {
        0 => "ahora".to_owned(),
        1..60 => format!("hace {minutes} min"),
        60..1440 => format!("hace {} h", minutes / 60),
        _ => format!("hace {} d", minutes / 1440),
    }
}

fn draw_picker(frame: &mut Frame, theme: &Theme, picker: &Picker, now_ms: i64, area: Rect) {
    let width = (area.width * 7 / 10).clamp(30.min(area.width), 76.min(area.width));
    let height = to_u16(picker.threads.len() + 2).min(14).min(area.height);
    let rect = Rect {
        x: area.x + (area.width - width) / 2,
        y: area.y + (area.height - height) / 2,
        width,
        height,
    };
    frame.render_widget(Clear, rect);
    let block = Block::new()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::new().fg(theme.accent))
        .title(" Conversaciones · Enter abre · Esc cierra ")
        .style(Style::new().bg(theme.surface).fg(theme.fg));
    let inner = block.inner(rect);
    frame.render_widget(block, rect);

    let rows = usize::from(inner.height);
    let room = usize::from(inner.width);
    // La ventana sigue a la fila elegida.
    let offset = (picker.selected + 1).saturating_sub(rows);
    let lines: Vec<Line> = picker
        .threads
        .iter()
        .enumerate()
        .skip(offset)
        .take(rows)
        .map(|(index, thread)| {
            let when = age(now_ms, thread.updated_at);
            let title_room = room.saturating_sub(when.width() + 4).max(1);
            let title = truncate(thread.title.as_deref().unwrap_or("(sin título)"), title_room);
            let gap = room.saturating_sub(title.width() + when.width() + 2);
            let line = Line::from(vec![
                Span::raw(format!(" {title}{}", " ".repeat(gap))),
                Span::styled(format!("{when} "), Style::new().fg(theme.muted)),
            ]);
            if index == picker.selected {
                line.style(Style::new().bg(theme.selected))
            } else {
                line
            }
        })
        .collect();
    frame.render_widget(Paragraph::new(lines), inner);
}

#[cfg(test)]
mod tests {
    use crossterm::event::KeyCode;
    use mayo_protocol::{AgentEvent, ThreadSummary, Usage};
    use ratatui::Terminal;
    use ratatui::backend::TestBackend;

    use super::*;
    use crate::app::Live;
    use crate::app::tests::{app, key, type_text};
    use crate::files::FileEntry;

    fn render(app: &mut App, width: u16, height: u16) -> String {
        let mut terminal = Terminal::new(TestBackend::new(width, height)).expect("terminal");
        terminal.draw(|frame| draw(frame, app)).expect("dibuja");
        terminal.backend().to_string()
    }

    fn conversation() -> App {
        let mut app = app();
        app.title = Some("Explicar el bucle del agente".into());
        app.items = vec![
            Item::User("¿Cómo funciona el bucle del agente?".into()),
            Item::Assistant {
                reasoning: "Repaso el ciclo.\nOrdeno los pasos.".into(),
                text: "## El ciclo\n\nCada turno pasa por estos pasos:\n\n- reúne contexto\n- razona y elige herramientas\n\n```rust\nloop { step().await?; }\n```\n\nY se detiene cuando verifica el resultado.".into(),
            },
            Item::Error("anthropic respondió 529: saturado".into()),
        ];
        app.last_usage = Usage { input_tokens: 1234, output_tokens: 80, ..Usage::default() };
        app.total_usage = Usage { input_tokens: 45_000, output_tokens: 3210, ..Usage::default() };
        app.files = vec![
            FileEntry { name: "crates".into(), is_dir: true },
            FileEntry { name: "docs".into(), is_dir: true },
            FileEntry { name: "Cargo.toml".into(), is_dir: false },
            FileEntry { name: "README.md".into(), is_dir: false },
        ];
        app
    }

    #[test]
    fn bienvenida_sin_modelo() {
        let mut app = app();
        app.model = None;
        insta::assert_snapshot!(render(&mut app, 80, 16));
    }

    #[test]
    fn conversacion_en_terminal_estrecha() {
        insta::assert_snapshot!(render(&mut conversation(), 60, 20));
    }

    #[test]
    fn conversacion_en_terminal_media() {
        insta::assert_snapshot!(render(&mut conversation(), 100, 30));
    }

    #[test]
    fn conversacion_ancha_con_panel_lateral() {
        let mut app = conversation();
        app.sidebar = true;
        insta::assert_snapshot!(render(&mut app, 160, 50));
    }

    #[test]
    fn el_panel_no_cabe_en_una_terminal_estrecha() {
        let mut app = conversation();
        app.sidebar = true;
        assert!(!render(&mut app, 80, 24).contains("Archivos"));
        assert!(render(&mut app, 120, 24).contains("Archivos"));
    }

    #[test]
    fn respuesta_en_curso_y_autocompletado() {
        let mut app = conversation();
        app.items.truncate(1);
        app.state = AgentState::Reasoning;
        app.live = Some(Live { reasoning: "Pienso en el orden.".into(), text: String::new() });
        type_text(&mut app, "/s");
        insta::assert_snapshot!(render(&mut app, 80, 18));
    }

    #[test]
    fn lista_de_conversaciones() {
        let mut app = conversation();
        app.now_ms = 10 * 3_600_000;
        app.on_agent(AgentEvent::Threads {
            threads: vec![
                ThreadSummary {
                    id: "a".into(),
                    title: Some("Explicar el bucle del agente".into()),
                    updated_at: 10 * 3_600_000 - 120_000,
                },
                ThreadSummary { id: "b".into(), title: None, updated_at: 3_600_000 },
            ],
        });
        app.on_terminal(key(KeyCode::Down));
        insta::assert_snapshot!(render(&mut app, 80, 18));
    }

    #[test]
    fn subir_y_bajar_se_limita_al_contenido() {
        let mut app = conversation();
        app.scroll_back = 9999;
        let top = render(&mut app, 60, 12);
        assert!(top.contains("¿Cómo funciona"), "arriba del todo se ve la pregunta");
        assert!(app.scroll_back < 9999);
        app.scroll_back = 0;
        assert!(render(&mut app, 60, 12).contains("529"), "abajo se ve lo último");
    }

    #[test]
    fn un_mensaje_largo_no_desborda_el_compositor() {
        let mut app = app();
        type_text(&mut app, &"palabra ".repeat(80));
        let screen = render(&mut app, 60, 20);
        // Seis filas de texto como mucho, más el borde.
        assert_eq!(screen.lines().filter(|line| line.contains("palabra")).count(), 6);
    }

    #[test]
    fn numeros_compactos_y_edades() {
        assert_eq!(compact(999), "999");
        assert_eq!(compact(1234), "1.2k");
        assert_eq!(compact(2_500_000), "2.5M");
        assert_eq!(age(1000, 900), "ahora");
        assert_eq!(age(3_600_000, 0), "hace 1 h");
        assert_eq!(age(90_000_000, 0), "hace 1 d");
        assert_eq!(age(0, 500), "ahora");
    }
}
