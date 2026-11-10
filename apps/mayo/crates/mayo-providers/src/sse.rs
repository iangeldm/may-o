//! Server-Sent Events: de bytes sueltos a eventos completos, y de eventos a
//! [`ModelEvent`]s con el [`Decoder`] de cada proveedor.

use mayo_protocol::ModelEvent;

use crate::error::ProviderError;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SseEvent {
    pub event: Option<String>,
    pub data: String,
}

/// Parser incremental: los trozos pueden cortar una línea (o un carácter
/// UTF-8) por cualquier parte.
#[derive(Debug, Default)]
pub struct SseParser {
    buffer: Vec<u8>,
    event: Option<String>,
    data: Vec<String>,
}

impl SseParser {
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<SseEvent> {
        self.buffer.extend_from_slice(chunk);
        let mut out = Vec::new();
        while let Some(end) = self.buffer.iter().position(|byte| *byte == b'\n') {
            let mut line: Vec<u8> = self.buffer.drain(..=end).collect();
            line.pop();
            if line.last() == Some(&b'\r') {
                line.pop();
            }
            self.line(&String::from_utf8_lossy(&line), &mut out);
        }
        out
    }

    /// Lo que quedó sin línea en blanco final al cerrarse la conexión.
    pub fn finish(&mut self) -> Option<SseEvent> {
        if !self.buffer.is_empty() {
            let line = std::mem::take(&mut self.buffer);
            let mut ignored = Vec::new();
            self.line(String::from_utf8_lossy(&line).trim_end_matches('\r'), &mut ignored);
        }
        self.take()
    }

    fn line(&mut self, line: &str, out: &mut Vec<SseEvent>) {
        if line.is_empty() {
            out.extend(self.take());
            return;
        }
        if line.starts_with(':') {
            return;
        }
        let (field, value) = match line.split_once(':') {
            Some((field, value)) => (field, value.strip_prefix(' ').unwrap_or(value)),
            None => (line, ""),
        };
        match field {
            "event" => self.event = Some(value.to_owned()),
            "data" => self.data.push(value.to_owned()),
            _ => {}
        }
    }

    fn take(&mut self) -> Option<SseEvent> {
        if self.data.is_empty() && self.event.is_none() {
            return None;
        }
        let data = self.data.join("\n");
        self.data.clear();
        Some(SseEvent { event: self.event.take(), data })
    }
}

pub type Decoded = Vec<Result<ModelEvent, ProviderError>>;

/// La mitad de un adaptador que entiende el stream de su proveedor.
pub trait Decoder: Send + 'static {
    fn on_event(&mut self, event: &SseEvent) -> Decoded;

    /// La conexión se cerró: lo que falte por emitir.
    fn finish(&mut self) -> Decoded {
        Vec::new()
    }
}

/// Pasa un texto SSE completo por un decodificador (para tests y grabaciones).
pub fn decode_all(decoder: &mut dyn Decoder, text: &str) -> Decoded {
    let mut parser = SseParser::default();
    let mut out = Vec::new();
    for event in parser.feed(text.as_bytes()) {
        out.extend(decoder.on_event(&event));
    }
    if let Some(event) = parser.finish() {
        out.extend(decoder.on_event(&event));
    }
    out.extend(decoder.finish());
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event(name: Option<&str>, data: &str) -> SseEvent {
        SseEvent { event: name.map(str::to_owned), data: data.to_owned() }
    }

    #[test]
    fn eventos_completos() {
        let mut parser = SseParser::default();
        let events =
            parser.feed(b"event: a\ndata: {\"x\":1}\n\n: comentario\ndata: uno\ndata: dos\n\n");
        assert_eq!(events, vec![event(Some("a"), "{\"x\":1}"), event(None, "uno\ndos")]);
        assert_eq!(parser.finish(), None);
    }

    #[test]
    fn aguanta_cortes_en_cualquier_byte() {
        let text = "event: delta\r\ndata: {\"t\":\"ñandú ✓\"}\r\n\r\ndata: [DONE]\r\n\r\n";
        let expected = vec![event(Some("delta"), "{\"t\":\"ñandú ✓\"}"), event(None, "[DONE]")];
        for size in 1..text.len() {
            let mut parser = SseParser::default();
            let mut events = Vec::new();
            for chunk in text.as_bytes().chunks(size) {
                events.extend(parser.feed(chunk));
            }
            assert_eq!(events, expected, "trozos de {size} bytes");
        }
    }

    #[test]
    fn sin_linea_final_se_entrega_al_cerrar() {
        let mut parser = SseParser::default();
        assert!(parser.feed(b"data: resto").is_empty());
        assert_eq!(parser.finish(), Some(event(None, "resto")));
    }

    #[test]
    fn dato_sin_espacio_tras_los_dos_puntos() {
        let mut parser = SseParser::default();
        assert_eq!(parser.feed(b"data:{\"a\":1}\n\n"), vec![event(None, "{\"a\":1}")]);
    }
}
