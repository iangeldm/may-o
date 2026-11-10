use unicode_width::UnicodeWidthChar;

/// El editor del mensaje: texto y cursor, sin saber nada de la pantalla.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Composer {
    text: String,
    /// Posición del cursor en bytes; siempre en un límite de carácter.
    cursor: usize,
}

impl Composer {
    pub fn text(&self) -> &str {
        &self.text
    }

    pub fn is_empty(&self) -> bool {
        self.text.is_empty()
    }

    pub fn set(&mut self, text: impl Into<String>) {
        self.text = text.into();
        self.cursor = self.text.len();
    }

    pub fn take(&mut self) -> String {
        self.cursor = 0;
        std::mem::take(&mut self.text)
    }

    pub fn insert(&mut self, c: char) {
        self.text.insert(self.cursor, c);
        self.cursor += c.len_utf8();
    }

    /// Pegar: los finales de línea de Windows se normalizan.
    pub fn insert_str(&mut self, text: &str) {
        let clean = text.replace("\r\n", "\n").replace('\r', "\n");
        self.text.insert_str(self.cursor, &clean);
        self.cursor += clean.len();
    }

    fn previous(&self) -> Option<usize> {
        self.text[..self.cursor].char_indices().next_back().map(|(index, _)| index)
    }

    fn next(&self) -> Option<usize> {
        self.text[self.cursor..].chars().next().map(|c| self.cursor + c.len_utf8())
    }

    pub fn backspace(&mut self) {
        if let Some(previous) = self.previous() {
            self.text.replace_range(previous..self.cursor, "");
            self.cursor = previous;
        }
    }

    pub fn delete(&mut self) {
        if let Some(next) = self.next() {
            self.text.replace_range(self.cursor..next, "");
        }
    }

    pub fn left(&mut self) {
        if let Some(previous) = self.previous() {
            self.cursor = previous;
        }
    }

    pub fn right(&mut self) {
        if let Some(next) = self.next() {
            self.cursor = next;
        }
    }

    /// Al principio de la línea actual.
    pub fn home(&mut self) {
        self.cursor = self.text[..self.cursor].rfind('\n').map_or(0, |index| index + 1);
    }

    pub fn end(&mut self) {
        self.cursor = self.text[self.cursor..]
            .find('\n')
            .map_or(self.text.len(), |index| self.cursor + index);
    }

    /// Borra hacia atrás hasta el inicio de la palabra (ctrl+w).
    pub fn delete_word(&mut self) {
        let before = &self.text[..self.cursor];
        let trimmed = before.trim_end_matches(|c: char| c.is_whitespace());
        let start = trimmed
            .char_indices()
            .rev()
            .find(|(_, c)| c.is_whitespace())
            .map_or(0, |(index, c)| index + c.len_utf8());
        self.text.replace_range(start..self.cursor, "");
        self.cursor = start;
    }

    pub fn has_newline(&self) -> bool {
        self.text.contains('\n')
    }

    /// Las líneas tal como se ven con `width` columnas y dónde cae el cursor
    /// (fila, columna). Corta por caracteres: así el cursor nunca miente.
    pub fn layout(&self, width: usize) -> (Vec<String>, (usize, usize)) {
        let width = width.max(1);
        let mut lines = vec![String::new()];
        let mut column = 0;
        let mut cursor = (0, 0);
        for (index, c) in self.text.char_indices() {
            if index == self.cursor {
                cursor = (lines.len() - 1, column);
            }
            if c == '\n' {
                lines.push(String::new());
                column = 0;
                continue;
            }
            let char_width = c.width().unwrap_or(0);
            if column + char_width > width {
                lines.push(String::new());
                column = 0;
                if index == self.cursor {
                    cursor = (lines.len() - 1, 0);
                }
            }
            if let Some(line) = lines.last_mut() {
                line.push(c);
            }
            column += char_width;
        }
        if self.cursor == self.text.len() {
            if column >= width {
                lines.push(String::new());
                column = 0;
            }
            cursor = (lines.len() - 1, column);
        }
        (lines, cursor)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn typed(text: &str) -> Composer {
        let mut composer = Composer::default();
        for c in text.chars() {
            composer.insert(c);
        }
        composer
    }

    #[test]
    fn edita_con_caracteres_de_varios_bytes() {
        let mut composer = typed("ñandú");
        composer.left();
        composer.backspace();
        assert_eq!(composer.text(), "ñanú");
        composer.home();
        composer.delete();
        assert_eq!(composer.text(), "anú");
        composer.end();
        composer.insert('!');
        assert_eq!(composer.text(), "anú!");
        composer.right();
        composer.home();
        composer.left();
        composer.backspace();
        assert_eq!(composer.text(), "anú!");
    }

    #[test]
    fn borra_la_palabra_anterior() {
        let mut composer = typed("hola mundo  ");
        composer.delete_word();
        assert_eq!(composer.text(), "hola ");
        composer.delete_word();
        assert_eq!(composer.text(), "");
        composer.delete_word();
        assert_eq!(composer.text(), "");
    }

    #[test]
    fn inicio_y_fin_son_de_la_linea() {
        let mut composer = Composer::default();
        composer.insert_str("uno\r\ndos");
        assert_eq!(composer.text(), "uno\ndos");
        assert!(composer.has_newline());
        composer.home();
        composer.insert('>');
        assert_eq!(composer.text(), "uno\n>dos");
        composer.end();
        composer.insert('<');
        assert_eq!(composer.text(), "uno\n>dos<");
    }

    #[test]
    fn el_cursor_cae_donde_se_ve() {
        let composer = typed("abcdef");
        assert_eq!(composer.layout(4), (vec!["abcd".to_owned(), "ef".to_owned()], (1, 2)));

        // Justo al llenar la línea, el cursor pasa a la siguiente.
        assert_eq!(typed("abcd").layout(4), (vec!["abcd".to_owned(), String::new()], (1, 0)));

        let mut composer = typed("ab\ncd");
        composer.left();
        assert_eq!(composer.layout(10).1, (1, 1));
        composer.home();
        composer.left();
        assert_eq!(composer.layout(10).1, (0, 2));
        assert_eq!(Composer::default().layout(10), (vec![String::new()], (0, 0)));
    }

    #[test]
    fn tomar_vacia_el_editor() {
        let mut composer = typed("hola");
        assert_eq!(composer.take(), "hola");
        assert!(composer.is_empty());
        composer.set("otra");
        composer.insert('!');
        assert_eq!(composer.text(), "otra!");
    }
}
