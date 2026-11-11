//! Recortes de texto para que una salida enorme no se coma el contexto.

/// Lo máximo que una herramienta le devuelve al modelo, en caracteres.
pub const MAX_OUTPUT_CHARS: usize = 30_000;

/// Conserva el principio y (sobre todo) el final: en la salida de un
/// comando, el error suele estar abajo.
pub fn truncate_middle(text: &str, max_chars: usize) -> String {
    let total = text.chars().count();
    if total <= max_chars {
        return text.to_owned();
    }
    let head = max_chars / 3;
    let tail = max_chars - head;
    let head_end = text.char_indices().nth(head).map_or(text.len(), |(index, _)| index);
    let tail_start = text.char_indices().nth(total - tail).map_or(text.len(), |(index, _)| index);
    format!(
        "{}\n… [{} caracteres omitidos] …\n{}",
        &text[..head_end],
        total - head - tail,
        &text[tail_start..]
    )
}

/// Una línea recortada a `max` caracteres.
pub fn clip(line: &str, max: usize) -> String {
    match line.char_indices().nth(max) {
        Some((index, _)) => format!("{}…", &line[..index]),
        None => line.to_owned(),
    }
}

/// 1536 → "1.5 KB".
pub fn human_size(bytes: u64) -> String {
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    #[allow(clippy::cast_precision_loss)]
    let mut value = bytes as f64;
    let mut unit = 0;
    while value >= 1024.0 && unit < UNITS.len() - 1 {
        value /= 1024.0;
        unit += 1;
    }
    if unit == 0 { format!("{bytes} B") } else { format!("{value:.1} {}", UNITS[unit]) }
}

/// «1 línea», «3 líneas».
pub fn count(n: usize, one: &str, many: &str) -> String {
    if n == 1 { format!("1 {one}") } else { format!("{n} {many}") }
}

/// Junta trozos de bytes en texto sin romper un carácter UTF-8 partido
/// entre dos trozos.
#[derive(Debug, Default)]
pub struct Utf8Stream {
    pending: Vec<u8>,
}

impl Utf8Stream {
    pub fn push(&mut self, chunk: &[u8]) -> String {
        self.pending.extend_from_slice(chunk);
        let valid = match std::str::from_utf8(&self.pending) {
            Ok(_) => self.pending.len(),
            // Un carácter a medias al final espera al siguiente trozo; lo
            // inválido de verdad se reemplaza.
            Err(error) if error.error_len().is_none() => error.valid_up_to(),
            Err(_) => self.pending.len(),
        };
        let rest = self.pending.split_off(valid);
        let text = String::from_utf8_lossy(&self.pending).into_owned();
        self.pending = rest;
        text
    }

    pub fn finish(&mut self) -> String {
        String::from_utf8_lossy(&std::mem::take(&mut self.pending)).into_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recorta_por_el_medio_sin_partir_caracteres() {
        assert_eq!(truncate_middle("corto", 10), "corto");
        let long = "á".repeat(100);
        let cut = truncate_middle(&long, 30);
        assert!(cut.starts_with(&"á".repeat(10)));
        assert!(cut.ends_with(&"á".repeat(20)));
        assert!(cut.contains("[70 caracteres omitidos]"));
        assert_eq!(clip("añadir", 2), "añ…");
        assert_eq!(clip("ab", 2), "ab");
    }

    #[test]
    fn tamanos_y_plurales() {
        assert_eq!(human_size(512), "512 B");
        assert_eq!(human_size(1536), "1.5 KB");
        assert_eq!(human_size(5 * 1024 * 1024), "5.0 MB");
        assert_eq!(count(1, "línea", "líneas"), "1 línea");
        assert_eq!(count(0, "línea", "líneas"), "0 líneas");
    }

    #[test]
    fn un_caracter_partido_entre_trozos_no_se_rompe() {
        let bytes = "añ€".as_bytes();
        let mut stream = Utf8Stream::default();
        let mut out = String::new();
        for byte in bytes {
            out.push_str(&stream.push(&[*byte]));
        }
        out.push_str(&stream.finish());
        assert_eq!(out, "añ€");
        // Un byte inválido se reemplaza y no atasca lo que sigue.
        let mut stream = Utf8Stream::default();
        assert_eq!(stream.push(&[b'a', 0xff, b'b']), "a\u{fffd}b");
    }
}
