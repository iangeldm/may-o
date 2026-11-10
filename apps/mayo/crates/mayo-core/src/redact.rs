//! Quita lo que parece una clave antes de que llegue a un registro o a un
//! mensaje de error.

const PREFIXES: &[&str] =
    &["sk-", "sk_", "gsk_", "xai-", "AIza", "ghp_", "gho_", "github_pat_", "eyJ"];
const MIN_LEN: usize = 20;
const MARK: &str = "[redactado]";

fn is_token_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || matches!(c, '_' | '-' | '.' | '+' | '/' | '=')
}

fn looks_secret(word: &str, after_bearer: bool) -> bool {
    if word.len() < MIN_LEN {
        return false;
    }
    after_bearer || PREFIXES.iter().any(|prefix| word.starts_with(prefix))
}

/// Reemplaza por `[redactado]` las palabras largas que empiezan como una
/// clave conocida y lo que sigue a `Bearer `.
pub fn redact(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut word = String::new();
    let mut after_bearer = false;

    let flush = |word: &mut String, out: &mut String, after_bearer: &mut bool| {
        if word.is_empty() {
            return;
        }
        if looks_secret(word, *after_bearer) {
            out.push_str(MARK);
        } else {
            out.push_str(word);
        }
        *after_bearer = word.eq_ignore_ascii_case("bearer");
        word.clear();
    };

    for c in text.chars() {
        if is_token_char(c) {
            word.push(c);
        } else {
            flush(&mut word, &mut out, &mut after_bearer);
            // Solo un espacio separa `Bearer` de su token.
            if c != ' ' {
                after_bearer = false;
            }
            out.push(c);
        }
    }
    flush(&mut word, &mut out, &mut after_bearer);
    out
}

#[cfg(test)]
mod tests {
    use super::redact;

    #[test]
    fn quita_claves_y_tokens() {
        assert_eq!(
            redact("clave sk-ant-api03-abcdefghijklmnopqrstuvwxyz mala"),
            "clave [redactado] mala"
        );
        assert_eq!(
            redact("Authorization: Bearer abcdefghijklmnop1234567890"),
            "Authorization: Bearer [redactado]"
        );
        assert_eq!(
            redact("{\"key\":\"AIzaSyA1234567890abcdefghij\"}"),
            "{\"key\":\"[redactado]\"}"
        );
    }

    #[test]
    fn deja_el_texto_normal() {
        let text = "leí src/session/loop.ts (140 líneas) y sk-corto no es clave";
        assert_eq!(redact(text), text);
    }
}
