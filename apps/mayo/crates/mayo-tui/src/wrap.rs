use unicode_width::{UnicodeWidthChar, UnicodeWidthStr};

/// Parte un texto en líneas que caben en `width` columnas, cortando por
/// palabras (y por caracteres si una palabra sola no cabe). Mide en columnas
/// de terminal, no en bytes: «ñ» ocupa una y un emoji dos.
pub fn wrap(text: &str, width: usize) -> Vec<String> {
    let width = width.max(1);
    let mut out = Vec::new();
    for line in text.split('\n') {
        let line = line.trim_end_matches('\r').replace('\t', "    ");
        if line.width() <= width {
            out.push(line);
            continue;
        }
        let mut current = String::new();
        let mut used = 0;
        // Tras un corte la línea nueva no empieza con el espacio separador.
        let mut fresh = true;
        for (index, word) in line.split(' ').enumerate() {
            let word_width = word.width();
            let separator = usize::from(index > 0 && !fresh);
            if used + separator + word_width <= width {
                if separator == 1 {
                    current.push(' ');
                }
                current.push_str(word);
                used += separator + word_width;
                fresh = false;
                continue;
            }
            if !current.is_empty() {
                out.push(std::mem::take(&mut current));
                used = 0;
            }
            for c in word.chars() {
                let char_width = c.width().unwrap_or(0);
                if used + char_width > width {
                    out.push(std::mem::take(&mut current));
                    used = 0;
                }
                current.push(c);
                used += char_width;
            }
            fresh = false;
        }
        out.push(current);
    }
    out
}

/// Recorta a `width` columnas, con «…» si sobraba.
pub fn truncate(text: &str, width: usize) -> String {
    if text.width() <= width {
        return text.to_owned();
    }
    let mut out = String::new();
    let mut used = 0;
    for c in text.chars() {
        let char_width = c.width().unwrap_or(0);
        if used + char_width + 1 > width {
            break;
        }
        out.push(c);
        used += char_width;
    }
    out.push('…');
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn corta_por_palabras() {
        assert_eq!(wrap("uno dos tres cuatro", 8), vec!["uno dos", "tres", "cuatro"]);
        assert_eq!(wrap("cabe", 10), vec!["cabe"]);
        assert_eq!(wrap("a\n\nb", 10), vec!["a", "", "b"]);
    }

    #[test]
    fn parte_una_palabra_que_no_cabe() {
        assert_eq!(wrap("abcdefghij", 4), vec!["abcd", "efgh", "ij"]);
        assert_eq!(wrap("hola abcdefghij fin", 4), vec!["hola", "abcd", "efgh", "ij", "fin"]);
    }

    #[test]
    fn mide_columnas_no_bytes() {
        assert_eq!(wrap("ñandú ñandú", 5), vec!["ñandú", "ñandú"]);
        // Cada ideograma ocupa dos columnas.
        assert_eq!(wrap("日本語テキスト", 6), vec!["日本語", "テキス", "ト"]);
    }

    #[test]
    fn conserva_la_sangria_de_una_linea_larga() {
        assert_eq!(wrap("    let x = 1 + 2;", 12), vec!["    let x =", "1 + 2;"]);
    }

    #[test]
    fn recorta_con_puntos() {
        assert_eq!(truncate("hola mundo", 20), "hola mundo");
        assert_eq!(truncate("hola mundo", 6), "hola …");
        assert_eq!(truncate("日本語テキスト", 5).width(), 5);
    }
}
