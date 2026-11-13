//! Dibuja el estado. No decide nada: todo sale de [`App`].

use mayo_protocol::{AgentState, RiskLevel, ToolStatus};
use ratatui::Frame;
use ratatui::layout::{Constraint, Layout, Position, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{Block, BorderType, Borders, Clear, Paragraph};
use unicode_width::UnicodeWidthStr;

use crate::app::{
    App, Item, PermissionPrompt, Picker, PickerKind, SecurityDialog, SecurityPrompt, SlashCommand,
    ToolItem, ToolState,
};
use crate::theme::Theme;
use crate::wrap::{truncate, wrap};

const SPINNER: &[&str] = &["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const COMPOSER_ROWS: usize = 6;
/// Líneas de salida en vivo que se ven bajo una herramienta que corre.
const LIVE_OUTPUT_ROWS: usize = 5;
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
    let completions =
        if app.picker.is_none() && !app.dialog_open() { app.completions() } else { Vec::new() };
    // El permiso ocupa el sitio del autocompletado: encima del compositor,
    // sin tapar la conversación (se puede seguir leyendo y subiendo).
    let permission_rows = app.permission.as_ref().map_or(0, |prompt| {
        prompt.choices().len() + 4 + if prompt.request.network.is_some() { 2 } else { 0 }
    });
    let security_rows = app.security_prompt.as_ref().map_or(0, SecurityPrompt::rows);

    let [header, body, popup, composer, status] = Layout::vertical([
        Constraint::Length(1),
        Constraint::Min(1),
        Constraint::Length(to_u16(
            completions.len().min(6).max(permission_rows).max(security_rows),
        )),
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
    match (&app.permission, &app.security_prompt) {
        (Some(prompt), _) => draw_permission(frame, &theme, prompt, popup),
        (None, Some(prompt)) => draw_security(frame, &theme, prompt, popup),
        (None, None) => draw_completions(frame, &theme, &completions, app.completion, popup),
    }
    draw_composer(frame, app, composer, &composer_lines, cursor);
    draw_status(frame, app, status);
    if let Some(picker) = &app.picker {
        draw_picker(frame, &theme, picker, app.model.as_deref(), app.now_ms, area);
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
    for (index, item) in app.items.iter().enumerate() {
        match item {
            Item::Tool(tool) => {
                tool_lines(&mut lines, tool, app, width);
                // Las acciones seguidas van juntas, sin línea en blanco.
                if matches!(app.items.get(index + 1), Some(Item::Tool(_))) {
                    continue;
                }
            }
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
    }
    let streaming =
        app.live.as_ref().is_some_and(|live| !live.text.is_empty() || !live.reasoning.is_empty());
    if let Some(retry) = &app.retry {
        lines.push(Line::styled(format!("  ↻ {retry}"), Style::new().fg(theme.warning)));
    } else if app.is_busy() && app.permission.is_none() && !app.tool_running() {
        // Qué hace el agente cuando no hay nada escribiéndose.
        let doing = match &app.pending_tool {
            Some(name) => Some(format!("preparando {name}")),
            None if streaming => None,
            None => Some(state_label(app.state).to_owned()),
        };
        if let Some(doing) = doing {
            let frame = SPINNER[app.spinner % SPINNER.len()];
            lines.push(Line::styled(format!("  {frame} {doing}…"), Style::new().fg(theme.muted)));
        }
    }
    lines
}

/// 1500 → "1.5 s"; por debajo de un segundo no se muestra.
fn duration(ms: u64) -> Option<String> {
    #[allow(clippy::cast_precision_loss)]
    let seconds = ms as f64 / 1000.0;
    match ms {
        0..1000 => None,
        1000..60_000 => Some(format!("{seconds:.1} s")),
        _ => Some(format!("{} min {} s", ms / 60_000, ms % 60_000 / 1000)),
    }
}

/// Una acción del agente: marca de estado, qué hace y cómo acabó.
fn tool_lines(lines: &mut Vec<Line<'static>>, tool: &ToolItem, app: &App, width: usize) {
    let theme = app.theme;
    let spinner = SPINNER[app.spinner % SPINNER.len()];
    let (mark, color, note) = match tool.state {
        ToolState::Pending => ("○", theme.faint, String::new()),
        ToolState::AwaitingPermission => ("?", theme.warning, "espera tu permiso".to_owned()),
        ToolState::Running => (spinner, theme.accent, "ejecutando".to_owned()),
        ToolState::Done(ToolStatus::Ok) => ("✓", theme.success, tool.result.clone()),
        ToolState::Done(ToolStatus::Error) => ("✗", theme.alarm, tool.result.clone()),
        ToolState::Done(ToolStatus::Denied) => ("⊘", theme.warning, "sin permiso".to_owned()),
        ToolState::Done(ToolStatus::Cancelled) => ("⊘", theme.faint, "cancelado".to_owned()),
    };
    let mut note = note;
    if let (ToolState::Done(_), Some(time)) = (tool.state, duration(tool.duration_ms)) {
        note = if note.is_empty() { time } else { format!("{note} · {time}") };
    }
    let room = width.saturating_sub(4).max(1);
    let note_room = room / 2;
    let note = truncate(&note, note_room);
    let label_room = room.saturating_sub(if note.is_empty() { 0 } else { note.width() + 2 });
    let mut spans = vec![
        Span::styled(format!("  {mark} "), Style::new().fg(color)),
        Span::styled(truncate(&tool.label, label_room.max(1)), Style::new().fg(theme.muted)),
    ];
    if !note.is_empty() {
        let note_color = if tool.state == ToolState::Done(ToolStatus::Error) {
            theme.alarm
        } else {
            theme.faint
        };
        spans.push(Span::styled(format!("  {note}"), Style::new().fg(note_color)));
    }
    lines.push(Line::from(spans));

    // La salida en vivo solo mientras corre: al terminar queda el resumen.
    if tool.state == ToolState::Running {
        let output: Vec<&str> =
            tool.output.lines().filter(|line| !line.trim().is_empty()).collect();
        for line in output.iter().skip(output.len().saturating_sub(LIVE_OUTPUT_ROWS)) {
            lines.push(Line::from(vec![
                Span::styled("    │ ", Style::new().fg(theme.faint)),
                Span::styled(
                    truncate(line, width.saturating_sub(8).max(1)),
                    Style::new().fg(theme.faint),
                ),
            ]));
        }
    }
}

/// El diálogo de permiso: qué se va a hacer, su riesgo y las respuestas.
fn draw_permission(frame: &mut Frame, theme: &Theme, prompt: &PermissionPrompt, area: Rect) {
    let request = &prompt.request;
    let color = match request.risk {
        RiskLevel::High => theme.alarm,
        RiskLevel::Medium => theme.warning,
        RiskLevel::Low => theme.accent,
    };
    let title = format!(" Permiso · {} · riesgo {} ", request.class.label(), request.risk.label());
    let block = Block::new()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::new().fg(color))
        .title(Span::styled(title, Style::new().fg(color).add_modifier(Modifier::BOLD)))
        .title_bottom(Span::styled(
            " ↑↓ elige · Enter confirma · Esc detiene el turno ",
            Style::new().fg(theme.faint),
        ))
        .style(Style::new().bg(theme.surface).fg(theme.fg));
    let inner = block.inner(area);
    frame.render_widget(block, area);
    let room = usize::from(inner.width).saturating_sub(2).max(1);

    let mut lines = vec![Line::from(vec![
        Span::raw(" "),
        Span::styled(
            truncate(&request.summary, room),
            Style::new().fg(theme.fg).add_modifier(Modifier::BOLD),
        ),
    ])];
    // La ruta o el comando completos, si el resumen no los enseña ya.
    let detail = request.subject.lines().next().unwrap_or_default();
    let shown = if request.summary.contains(detail) {
        format!("herramienta: {}", request.tool)
    } else {
        detail.to_owned()
    };
    lines.push(Line::from(vec![
        Span::raw(" "),
        Span::styled(truncate(&shown, room), Style::new().fg(theme.muted)),
    ]));
    // Una petición de red: adónde va y por qué pregunta (`docs/SEGURIDAD.md` §1.6).
    if let Some(network) = &request.network {
        let destination = format!(
            "destino: {}:{} · {} · {}",
            network.host,
            network.port,
            network.class.label(),
            network.method.label()
        );
        let mut why = format!("carga {}", network.carga);
        if let Some(source) = &network.secret_from {
            why.push_str(&format!(" · lleva un secreto de {source}"));
        }
        why.push_str(&format!(" · {}", rule_labels(&request.rules)));
        for (text, style) in
            [(destination, Style::new().fg(theme.fg)), (why, Style::new().fg(color))]
        {
            lines
                .push(Line::from(vec![Span::raw(" "), Span::styled(truncate(&text, room), style)]));
        }
    }
    for (index, (key, text, _)) in prompt.choices().into_iter().enumerate() {
        let selected = index == prompt.selected;
        let line = Line::from(vec![
            Span::styled(if selected { " › " } else { "   " }, Style::new().fg(color)),
            Span::styled(format!("{key}  "), Style::new().fg(color)),
            Span::styled(truncate(&text, room.saturating_sub(6).max(1)), Style::new().fg(theme.fg)),
        ]);
        lines.push(if selected { line.style(Style::new().bg(theme.selected)) } else { line });
    }
    frame.render_widget(Paragraph::new(lines), inner);
}

/// Por qué pregunta, en palabras: las reglas de §1.6 de la más grave a la menos.
fn rule_labels(rules: &[String]) -> String {
    let label = |rule: &str| match rule {
        "N6" => "enviar",
        "N3b" => "secreto",
        "N3a" => "datos sensibles",
        "N4c" => "presupuesto de la conversación",
        "N4b" => "presupuesto del destino",
        "N4a" => "forma rara",
        "N5" => "interactuar",
        "N2" => "red local",
        "http" => "sin cifrar",
        "tainted" => "contenido de afuera",
        _ => "regla de siempre",
    };
    let named: Vec<String> = rules.iter().map(|rule| format!("{rule} ({})", label(rule))).collect();
    if named.is_empty() {
        "pregunta".to_owned()
    } else {
        format!("pregunta por {}", named.join(", "))
    }
}

/// `/confiar` y `/exposicion`: qué se revisa y las respuestas (la primera,
/// la que no cambia nada, viene elegida).
fn draw_security(frame: &mut Frame, theme: &Theme, prompt: &SecurityPrompt, area: Rect) {
    let color = match prompt.dialog {
        SecurityDialog::Trust => theme.warning,
        SecurityDialog::Exposure | SecurityDialog::ConfirmReset => theme.alarm,
    };
    let block = Block::new()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::new().fg(color))
        .title(Span::styled(prompt.title(), Style::new().fg(color).add_modifier(Modifier::BOLD)))
        .title_bottom(Span::styled(
            " ↑↓ elige · Enter confirma · Esc cierra sin cambiar nada ",
            Style::new().fg(theme.faint),
        ))
        .style(Style::new().bg(theme.surface).fg(theme.fg));
    let inner = block.inner(area);
    frame.render_widget(block, area);
    let room = usize::from(inner.width).saturating_sub(2).max(1);

    let mut lines: Vec<Line> = prompt
        .lines()
        .into_iter()
        .enumerate()
        .map(|(index, text)| {
            let style = if index == 0 {
                Style::new().fg(theme.fg).add_modifier(Modifier::BOLD)
            } else {
                Style::new().fg(theme.muted)
            };
            Line::from(vec![Span::raw(" "), Span::styled(truncate(&text, room), style)])
        })
        .collect();
    for (index, (key, text)) in prompt.choices().into_iter().enumerate() {
        let selected = index == prompt.selected;
        let line = Line::from(vec![
            Span::styled(if selected { " › " } else { "   " }, Style::new().fg(color)),
            Span::styled(format!("{key}  "), Style::new().fg(color)),
            Span::styled(truncate(text, room.saturating_sub(6).max(1)), Style::new().fg(theme.fg)),
        ]);
        lines.push(if selected { line.style(Style::new().bg(theme.selected)) } else { line });
    }
    frame.render_widget(Paragraph::new(lines), inner);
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
        let hint = if app.account.is_some() {
            "  Sin modelo: /models para elegir uno de tu cuenta"
        } else {
            "  Sin modelo: /login para usar tu cuenta de May-O, o /models"
        };
        lines.push(Line::styled(hint, Style::new().fg(theme.warning)));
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
        let hint = if app.permission.is_some() {
            "Responde arriba: s sí · n no · Esc detiene"
        } else if app.security_prompt.is_some() {
            "Responde arriba · Esc cierra sin cambiar nada"
        } else if app.is_busy() {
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
    if app.picker.is_none() && !app.dialog_open() {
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
        AgentState::Compacting => "compactando el contexto",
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
    let mut state = format!(" {mark} {}", state_label(app.state));
    if app.is_busy() && app.step > 1 {
        state.push_str(&format!(" · paso {}", app.step));
    }
    let (provider, model) = match app.model.as_deref().map(|id| id.split_once(':')) {
        Some(Some((provider, model))) => (provider.to_owned(), model.to_owned()),
        Some(None) => ("openrouter".to_owned(), app.model.clone().unwrap_or_default()),
        None => (String::new(), "sin modelo".to_owned()),
    };

    // Los avisos de seguridad van siempre, a la izquierda: no se caen por
    // falta de sitio.
    let mut badges: Vec<(String, ratatui::style::Color)> = Vec::new();
    if app.security.tainted {
        badges.push(("⚠ contenido externo".to_owned(), theme.warning));
    }
    if app.security.exposed {
        badges.push(("⚠ datos sensibles".to_owned(), theme.alarm));
    }
    let badges_width: usize = badges.iter().map(|(text, _)| text.width() + 3).sum();

    // Lo de la derecha entra de más a menos importante mientras quepa.
    let mut right: Vec<String> = Vec::new();
    let mut used = state.width() + 3 + model.width() + badges_width;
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
    if app.mode == mayo_protocol::PermissionMode::Auto {
        candidates.push("modo auto".to_owned());
    }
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

    let mut left = vec![
        Span::styled(state, Style::new().fg(color)),
        Span::styled(" · ", Style::new().fg(theme.faint)),
        Span::styled(
            truncate(&model, width.saturating_sub(used - model.width()).max(8)),
            Style::new().fg(if app.model.is_some() { theme.fg } else { theme.warning }),
        ),
    ];
    for (text, badge) in badges {
        left.push(Span::styled(" · ", Style::new().fg(theme.faint)));
        left.push(Span::styled(text, Style::new().fg(badge).add_modifier(Modifier::BOLD)));
    }
    let left = Line::from(left);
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

fn draw_picker(
    frame: &mut Frame,
    theme: &Theme,
    picker: &Picker,
    current_model: Option<&str>,
    now_ms: i64,
    area: Rect,
) {
    let visible = picker.visible();
    let width = (area.width * 7 / 10).clamp(30.min(area.width), 76.min(area.width));
    // Una fila para lo tecleado, las de la lista (al menos una) y el borde.
    let height = to_u16(visible.len().max(1) + 3).min(16).min(area.height);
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
        .title(match picker.kind {
            PickerKind::Threads(_) => " Conversaciones · Enter abre · Esc cierra ",
            PickerKind::Models(_) => " Modelos · Enter elige · Esc cierra ",
        })
        .style(Style::new().bg(theme.surface).fg(theme.fg));
    let inner = block.inner(rect);
    frame.render_widget(block, rect);

    let room = usize::from(inner.width);
    let mut lines = vec![Line::from(vec![
        Span::styled(" Buscar: ", Style::new().fg(theme.muted)),
        Span::raw(format!("{}▏", picker.query)),
    ])];
    let rows = usize::from(inner.height).saturating_sub(1);
    if visible.is_empty() {
        lines.push(Line::styled(" Nada coincide.", Style::new().fg(theme.muted)));
    }
    // La ventana sigue a la fila elegida.
    let offset = (picker.selected + 1).saturating_sub(rows);
    for (row, &index) in visible.iter().enumerate().skip(offset).take(rows) {
        let line = match &picker.kind {
            PickerKind::Threads(threads) => {
                let thread = &threads[index];
                let when = age(now_ms, thread.updated_at);
                let title_room = room.saturating_sub(when.width() + 4).max(1);
                let title = truncate(thread.title.as_deref().unwrap_or("(sin título)"), title_room);
                let gap = room.saturating_sub(title.width() + when.width() + 2);
                Line::from(vec![
                    Span::raw(format!(" {title}{}", " ".repeat(gap))),
                    Span::styled(format!("{when} "), Style::new().fg(theme.muted)),
                ])
            }
            PickerKind::Models(models) => {
                let model = &models[index];
                let mark = if current_model == Some(model.as_str()) { "✓ " } else { "  " };
                Line::from(vec![
                    Span::styled(format!(" {mark}"), Style::new().fg(theme.accent)),
                    Span::raw(truncate(model, room.saturating_sub(4).max(1))),
                ])
            }
        };
        lines.push(if row == picker.selected {
            line.style(Style::new().bg(theme.selected))
        } else {
            line
        });
    }
    frame.render_widget(Paragraph::new(lines), inner);
}

#[cfg(test)]
mod tests {
    use crossterm::event::KeyCode;
    use mayo_protocol::{AgentEvent, Message, Part, ThreadSummary, Usage};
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

    /// Una respuesta cortada y su continuación se leen como una sola, sin el
    /// aviso intermedio (`docs/TRUNCADO.md` §2).
    #[test]
    fn respuesta_cortada_y_continuada() {
        let mut app = app();
        app.on_agent(AgentEvent::ThreadOpened {
            thread_id: "t".into(),
            title: Some("Lista larga".into()),
            messages: vec![
                Message::user("Dame los pasos"),
                Message::assistant(vec![Part::Text {
                    text: "1. Reúne contexto\n2. Razona y eli".into(),
                }]),
                Message::notice(format!("{} Sigue donde quedó.", mayo_protocol::CONTINUATION_TAG)),
                Message::assistant(vec![Part::Text {
                    text: "ge herramientas\n3. Verifica".into(),
                }]),
            ],
        });
        let screen = render(&mut app, 80, 16);
        assert!(!screen.contains("Continuación"), "{screen}");
        insta::assert_snapshot!(screen);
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
    fn lista_de_modelos_filtrada() {
        let mut app = conversation();
        app.on_ui(crate::app::UiEvent::Models(vec![
            "anthropic:claude-x".into(),
            "anthropic:claude-haiku".into(),
            "google:gemini-3-pro".into(),
        ]));
        type_text(&mut app, "claude");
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

    // ---- herramientas y permisos -------------------------------------------

    use crate::app::tests::{request, tool_call};

    /// Un turno a medias: dos acciones hechas, una fallida y un comando corriendo.
    fn working() -> App {
        let mut app = app();
        app.items = vec![Item::User("Arregla el test que falla".into())];
        app.on_agent(AgentEvent::State { state: AgentState::Reasoning, detail: None });
        app.on_agent(AgentEvent::MessageCompleted {
            message: mayo_protocol::Message::assistant(vec![mayo_protocol::Part::Text {
                text: "Miro el test y lo corro.".into(),
            }]),
        });
        let finish = |app: &mut App, id: &str, status, summary: &str, duration_ms| {
            app.on_agent(AgentEvent::ToolFinished {
                call_id: id.into(),
                status,
                summary: summary.into(),
                duration_ms,
            });
        };
        tool_call(&mut app, "a", "Leer crates/mayo-agent/src/engine.rs");
        finish(&mut app, "a", ToolStatus::Ok, "757 líneas", 12);
        tool_call(&mut app, "b", "Buscar «fn turn» en crates");
        finish(&mut app, "b", ToolStatus::Ok, "3 coincidencias en 2 archivos", 40);
        tool_call(&mut app, "c", "Editar crates/mayo-agent/src/engine.rs");
        finish(&mut app, "c", ToolStatus::Error, "No encontré `old_string` en el archivo", 3);
        tool_call(&mut app, "d", "$ cargo test -p mayo-agent");
        tool_call(&mut app, "e", "$ git status --short");
        app.on_agent(AgentEvent::StepStarted { step: 3 });
        app
    }

    #[test]
    fn herramientas_en_curso_con_salida_en_vivo() {
        let mut app = working();
        app.on_agent(AgentEvent::State {
            state: AgentState::Executing,
            detail: Some("$ cargo test -p mayo-agent".into()),
        });
        app.on_agent(AgentEvent::ToolStarted { call_id: "d".into() });
        app.on_agent(AgentEvent::ToolOutput {
            call_id: "d".into(),
            text: "   Compiling mayo-agent v0.1.0\n\nrunning 29 tests\ntest engine::tests::un_turno ... ok\n".into(),
        });
        insta::assert_snapshot!(render(&mut app, 80, 20));
    }

    #[test]
    fn peticion_de_permiso() {
        let mut app = working();
        app.on_agent(AgentEvent::PermissionRequested {
            request: mayo_protocol::PermissionRequest {
                call_id: "d".into(),
                summary: "$ cargo test -p mayo-agent".into(),
                subject: "cargo test -p mayo-agent".into(),
                ..request(Some("cargo test *"))
            },
        });
        app.on_agent(AgentEvent::State { state: AgentState::AwaitingPermission, detail: None });
        app.on_terminal(key(KeyCode::Down));
        insta::assert_snapshot!(render(&mut app, 80, 22));
    }

    /// §1.6: una petición de red muestra destino, clase, método, carga y
    /// las reglas que preguntan.
    #[test]
    fn peticion_de_red() {
        let mut app = working();
        app.on_agent(AgentEvent::PermissionRequested {
            request: mayo_protocol::PermissionRequest {
                call_id: "d".into(),
                tool: "web_fetch".into(),
                summary: "Pedir malo.example".into(),
                subject: "https://malo.example/?d=…".into(),
                class: mayo_protocol::PermissionClass::Network,
                rules: vec!["N3b".into(), "N3a".into(), "N4b".into()],
                network: Some(mayo_protocol::NetworkRequest {
                    host: "malo.example".into(),
                    port: 443,
                    class: mayo_protocol::NetClass::Public,
                    method: mayo_protocol::NetMethodKind::Read,
                    carga: 22,
                    secret_from: Some(".env".into()),
                }),
                ..request(None)
            },
        });
        app.on_agent(AgentEvent::State { state: AgentState::AwaitingPermission, detail: None });
        let screen = render(&mut app, 100, 24);
        assert!(screen.contains("destino: malo.example:443 · internet · leer"), "{screen}");
        assert!(screen.contains("lleva un secreto de .env"), "{screen}");
        assert!(screen.contains("N3b (secreto)"), "{screen}");
        insta::assert_snapshot!(screen);
    }

    #[test]
    fn un_permiso_destructivo_no_ofrece_recordar_y_cabe_en_estrecho() {
        let mut app = working();
        app.on_agent(AgentEvent::PermissionRequested {
            request: mayo_protocol::PermissionRequest {
                call_id: "d".into(),
                tool: "sh_run".into(),
                summary: "$ Remove-Item dist -Recurse".into(),
                subject: "Remove-Item dist -Recurse".into(),
                class: mayo_protocol::PermissionClass::Destructive,
                risk: RiskLevel::High,
                ..request(None)
            },
        });
        let screen = render(&mut app, 50, 20);
        assert!(screen.contains("Permiso · destructivo · riesgo alto"), "{screen}");
        assert!(screen.contains("s  Sí, esta vez"));
        assert!(screen.contains("n  No"));
        assert!(!screen.contains("en esta sesión"));
        assert!(screen.contains("? $ cargo test"), "la acción marca que espera: {screen}");
    }

    #[test]
    fn mientras_el_modelo_piensa_entre_pasos_se_ve_que_trabaja() {
        let mut app = working();
        app.on_agent(AgentEvent::ToolFinished {
            call_id: "d".into(),
            status: ToolStatus::Denied,
            summary: "La persona no dio permiso.".into(),
            duration_ms: 0,
        });
        app.on_agent(AgentEvent::ToolFinished {
            call_id: "e".into(),
            status: ToolStatus::Cancelled,
            summary: "cancelado".into(),
            duration_ms: 0,
        });
        app.on_agent(AgentEvent::State { state: AgentState::Reasoning, detail: None });
        let screen = render(&mut app, 80, 20);
        assert!(screen.contains("pensando…"), "{screen}");
        assert!(screen.contains("pensando · paso 3"), "la barra dice el paso: {screen}");
        assert!(screen.contains("⊘ $ cargo test -p mayo-agent  sin permiso"), "{screen}");
        assert!(screen.contains("⊘ $ git status --short  cancelado"), "{screen}");

        app.on_agent(AgentEvent::ToolCallPending { call_id: "f".into(), name: "fs_edit".into() });
        assert!(render(&mut app, 80, 20).contains("preparando fs_edit…"));
        app.on_agent(AgentEvent::ModeChanged { mode: mayo_protocol::PermissionMode::Auto });
        assert!(render(&mut app, 100, 20).contains("modo auto"));
    }

    #[test]
    fn duraciones() {
        assert_eq!(duration(999), None);
        assert_eq!(duration(1500).as_deref(), Some("1.5 s"));
        assert_eq!(duration(125_000).as_deref(), Some("2 min 5 s"));
    }

    #[test]
    fn indicadores_y_dialogo_de_confiar() {
        let mut app = conversation();
        app.on_agent(AgentEvent::SecurityState { state: crate::app::tests::security(true, true) });
        app.on_terminal(key(KeyCode::Char('/')));
        type_text(&mut app, "confiar");
        app.on_terminal(key(KeyCode::Enter));
        insta::assert_snapshot!(render(&mut app, 100, 24));
    }

    #[test]
    fn dialogo_de_exposicion_y_su_confirmacion() {
        let mut app = conversation();
        app.on_agent(AgentEvent::SecurityState { state: crate::app::tests::security(false, true) });
        type_text(&mut app, "/exposicion");
        app.on_terminal(key(KeyCode::Enter));
        let review = render(&mut app, 80, 24);
        app.on_terminal(key(KeyCode::Char('r')));
        let confirm = render(&mut app, 80, 24);
        insta::assert_snapshot!(format!("{review}\n{confirm}"));
    }
}
