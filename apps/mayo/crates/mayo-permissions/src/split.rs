//! Parte un comando de PowerShell o bash en sus comandos simples, sin
//! ejecutarlo: `git status && rm -rf x` son dos decisiones, no una. Respeta
//! comillas y `$( … )` para no partir dentro de un texto. No es un parser
//! completo; basta para decidir permisos.
//!
//! El escape cambia según la consola: en PowerShell es el acento grave y la
//! barra invertida es solo parte de una ruta (`"C:\temp\"` cierra la
//! comilla); en bash es la barra invertida (fuera de comillas simples).
//!
//! Origen: la tabla `ARITY` (el prefijo que se guarda con «Sí, siempre»)
//! sigue la idea de opencode (MIT, © 2025 opencode, `arity.ts`) que usa el
//! motor de TypeScript. Ver `THIRD_PARTY_NOTICES.md`.

use crate::re::{Lazy, lazy_regex};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Dialect {
    PowerShell,
    Posix,
}

impl Dialect {
    /// La consola que usa la terminal del agente en este equipo.
    pub fn local() -> Self {
        if cfg!(windows) { Dialect::PowerShell } else { Dialect::Posix }
    }

    /// ¿`c` escapa al siguiente carácter (fuera de comillas simples)?
    fn is_escape(self, c: char) -> bool {
        match self {
            Dialect::PowerShell => c == '`',
            Dialect::Posix => c == '\\',
        }
    }
}

fn push(parts: &mut Vec<String>, text: &str) {
    let trimmed = text.trim();
    if !trimmed.is_empty() {
        parts.push(trimmed.to_owned());
    }
}

/// Los comandos simples de una línea de comandos, en orden.
pub fn split_command(command: &str, dialect: Dialect) -> Vec<String> {
    let chars: Vec<char> = command.chars().collect();
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;
    let mut depth = 0usize;
    let mut i = 0;

    while i < chars.len() {
        let c = chars[i];
        let next = chars.get(i + 1).copied();
        i += 1;

        if let Some(open) = quote {
            current.push(c);
            if open == '"' && dialect.is_escape(c) {
                if let Some(next) = next {
                    current.push(next);
                    i += 1;
                }
            } else if c == open {
                quote = None;
            }
            continue;
        }
        if dialect.is_escape(c)
            && let Some(next) = next
        {
            current.push(c);
            current.push(next);
            i += 1;
            continue;
        }
        if c == '"' || c == '\'' {
            quote = Some(c);
            current.push(c);
            continue;
        }
        if c == '$' && next == Some('(') {
            depth += 1;
            current.push_str("$(");
            i += 1;
            continue;
        }
        if depth > 0 {
            if c == '(' {
                depth += 1;
            }
            if c == ')' {
                depth -= 1;
            }
            current.push(c);
            continue;
        }
        if (c == '&' && next == Some('&')) || (c == '|' && next == Some('|')) {
            push(&mut parts, &current);
            current.clear();
            i += 1;
            continue;
        }
        // `&` solo, al final o entre comandos, es «en segundo plano» en bash.
        let previous = if i >= 2 { chars.get(i - 2).copied() } else { None };
        let background =
            c == '&' && dialect == Dialect::Posix && next != Some('>') && previous != Some('>');
        if matches!(c, ';' | '|' | '\n' | '\r') || background {
            push(&mut parts, &current);
            current.clear();
            continue;
        }
        current.push(c);
    }
    push(&mut parts, &current);
    parts
}

/// Lo que va entre `{ … }` y `( … )` (bloques de script, agrupaciones,
/// `$( … )`, `@( … )`, `<( … )`) en el primer nivel, y en bash lo que va
/// entre acentos graves: también corre, así que se clasifica como un comando
/// más (`gci | % { Remove-Item $_ }`). Dentro de comillas simples nada
/// corre; dentro de dobles solo `$( … )` (y los acentos graves en bash).
pub fn blocks(command: &str, dialect: Dialect) -> Vec<String> {
    let chars: Vec<char> = command.chars().collect();
    block_ranges(&chars, dialect)
        .into_iter()
        .map(|(start, end)| chars[start..end].iter().collect::<String>().trim().to_owned())
        .filter(|block| !block.is_empty())
        .collect()
}

/// El comando sin lo de dentro de sus bloques (`% { … }` → `% {}`).
pub fn without_blocks(command: &str, dialect: Dialect) -> String {
    let chars: Vec<char> = command.chars().collect();
    let mut text = String::new();
    let mut from = 0;
    for (start, end) in block_ranges(&chars, dialect) {
        text.extend(&chars[from..start]);
        from = end;
    }
    text.extend(&chars[from..]);
    text
}

fn block_ranges(chars: &[char], dialect: Dialect) -> Vec<(usize, usize)> {
    let mut found = Vec::new();
    let mut quote: Option<char> = None;
    let mut start: Option<usize> = None;
    let mut depth = 0usize;
    let mut opener = ' ';
    let mut i = 0;

    while i < chars.len() {
        let c = chars[i];
        let next = chars.get(i + 1).copied();
        if quote == Some('\'') {
            if c == '\'' {
                quote = None;
            }
            i += 1;
            continue;
        }
        if dialect.is_escape(c) && next.is_some() {
            i += 2;
            continue;
        }
        if dialect == Dialect::Posix && c == '`' && depth == 0 {
            let end = chars[i + 1..]
                .iter()
                .position(|other| *other == '`')
                .map_or(chars.len(), |offset| i + 1 + offset);
            found.push((i + 1, end));
            i = end + 1;
            continue;
        }
        if quote == Some('"') {
            if c == '"' {
                quote = None;
            } else if c == '$' && next == Some('(') && depth == 0 {
                // En un texto entre comillas dobles solo `$( … )` se ejecuta.
                let end = closing(chars, i + 1);
                found.push(((i + 2).min(end), end));
                i = end;
            }
            i += 1;
            continue;
        }
        if c == '"' || c == '\'' {
            quote = Some(c);
        } else if c == '{' || c == '(' {
            if depth == 0 {
                opener = c;
                start = Some(i + 1);
            }
            if c == opener {
                depth += 1;
            }
        } else if depth > 0 && c == (if opener == '{' { '}' } else { ')' }) {
            depth -= 1;
            if depth == 0
                && let Some(start) = start
            {
                found.push((start, i));
            }
        }
        i += 1;
    }
    // Un bloque sin cerrar también se revisa (mejor de más).
    if depth > 0
        && let Some(start) = start
    {
        found.push((start, chars.len()));
    }
    found
}

/// Dónde cierra el paréntesis que abre en `open` (o el final).
fn closing(chars: &[char], open: usize) -> usize {
    let mut depth = 0usize;
    for (index, c) in chars.iter().enumerate().skip(open) {
        if *c == '(' {
            depth += 1;
        }
        if *c == ')' {
            depth = depth.saturating_sub(1);
            if depth == 0 {
                return index;
            }
        }
    }
    chars.len()
}

/// `powershell -EncodedCommand <base64>`: el comando va en base64
/// (UTF-16LE). PowerShell acepta cualquier prefijo del parámetro (`-e`,
/// `-ec`, `-enc`…).
static ENCODED: Lazy = lazy_regex!(
    r#"(?i)\b(?:powershell|pwsh)(?:\.exe)?\b[^\n]*?\s[-/](?:e|ec|en[a-z]*)\s+["']?([a-z0-9+/=]{4,})"#
);

/// ¿Lleva un comando en base64 (`-EncodedCommand`)?
pub fn has_encoded_command(command: &str) -> bool {
    // Si el motor se rinde, se da por escondido: se preguntará.
    ENCODED.is_match(command).unwrap_or(true)
}

/// Los comandos en base64 de `-EncodedCommand`, ya legibles.
pub fn encoded_payloads(command: &str) -> Vec<String> {
    ENCODED
        .captures_iter(command)
        .filter_map(Result::ok)
        .filter_map(|captures| captures.get(1).map(|group| group.as_str().to_owned()))
        .filter_map(|encoded| {
            let bytes = base64_decode(&encoded);
            let units: Vec<u16> =
                bytes.as_chunks::<2>().0.iter().map(|pair| u16::from_le_bytes(*pair)).collect();
            let text = String::from_utf16_lossy(&units);
            (!text.trim().is_empty()).then_some(text)
        })
        .collect()
}

/// Base64 estándar, tolerante: lo que no es del alfabeto se salta.
fn base64_decode(text: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len() * 3 / 4);
    let mut buffer = 0u32;
    let mut bits = 0u32;
    for byte in text.bytes() {
        let value = match byte {
            b'A'..=b'Z' => byte - b'A',
            b'a'..=b'z' => byte - b'a' + 26,
            b'0'..=b'9' => byte - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => continue,
        };
        buffer = (buffer << 6) | u32::from(value);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buffer >> bits) & 0xff) as u8);
        }
    }
    out
}

/// Cuántas palabras identifican el tipo de comando.
const ARITY: &[(&str, usize)] = &[
    ("git", 2),
    ("npm", 2),
    ("pnpm", 2),
    ("yarn", 2),
    ("bun", 2),
    ("npx", 2),
    ("pip", 2),
    ("docker", 2),
    ("cargo", 2),
    ("go", 2),
    ("dotnet", 2),
    ("winget", 2),
    ("gh", 3),
    ("kubectl", 3),
];

/// El prefijo que se guarda con «Sí, siempre»: `git commit -m "x"` →
/// `git commit`, `npm run dev` → `npm run dev`, `node app.js` → `node`. Así
/// se aprueba un tipo de comando, no uno exacto.
pub fn command_prefix(command: &str) -> String {
    let trimmed = command.trim();
    let trimmed = trimmed.strip_prefix('&').map_or(trimmed, str::trim_start);
    let words: Vec<&str> = trimmed.split_whitespace().collect();
    let head = words.first().map(|word| word.to_lowercase()).unwrap_or_default();
    let mut size = ARITY.iter().find(|(name, _)| *name == head).map_or(1, |(_, size)| *size);
    // `npm run dev`: el script también cuenta.
    if ["npm", "pnpm", "yarn", "bun"].contains(&head.as_str()) && words.get(1) == Some(&"run") {
        size = 3;
    }
    words
        .iter()
        .take(size)
        .filter(|word| !word.starts_with('-'))
        .copied()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Base64 en UTF-16LE, como lo pide `-EncodedCommand`.
    pub(crate) fn encode(text: &str) -> String {
        const ALPHABET: &[u8; 64] =
            b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let bytes: Vec<u8> = text.encode_utf16().flat_map(u16::to_le_bytes).collect();
        let mut out = String::new();
        for chunk in bytes.chunks(3) {
            let block = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
            let value = u32::from(block[0]) << 16 | u32::from(block[1]) << 8 | u32::from(block[2]);
            for (index, shift) in [18, 12, 6, 0].into_iter().enumerate() {
                if index <= chunk.len() {
                    out.push(ALPHABET[((value >> shift) & 63) as usize] as char);
                } else {
                    out.push('=');
                }
            }
        }
        out
    }

    #[test]
    fn parte_sin_partir_dentro_de_comillas() {
        assert_eq!(
            split_command(r#"git status && echo "a; b" | sort"#, Dialect::PowerShell),
            vec!["git status", r#"echo "a; b""#, "sort"]
        );
        assert_eq!(
            split_command("echo $(rm -rf x; ls)", Dialect::PowerShell),
            vec!["echo $(rm -rf x; ls)"]
        );
    }

    #[test]
    fn la_barra_invertida_no_escapa_la_comilla_en_powershell() {
        assert_eq!(
            split_command(r#"Get-ChildItem "C:\temp\"; Remove-Item x"#, Dialect::PowerShell),
            vec![r#"Get-ChildItem "C:\temp\""#, "Remove-Item x"]
        );
        // En bash sí la escapa: la comilla no cierra y el `;` queda dentro.
        assert_eq!(split_command(r#"echo "a\"; b""#, Dialect::Posix), vec![r#"echo "a\"; b""#]);
    }

    #[test]
    fn el_ampersand_solo_parte_en_bash() {
        assert_eq!(split_command("sleep 5 & rm x", Dialect::Posix), vec!["sleep 5", "rm x"]);
        assert_eq!(split_command("ls 2>&1", Dialect::Posix), vec!["ls 2>&1"]);
        assert_eq!(split_command("& node x.js", Dialect::PowerShell), vec!["& node x.js"]);
    }

    #[test]
    fn saca_los_bloques_que_tambien_corren() {
        assert_eq!(
            blocks("gci | % { Remove-Item $_ }", Dialect::PowerShell),
            vec!["Remove-Item $_"]
        );
        assert_eq!(without_blocks("gci | % { Remove-Item $_ }", Dialect::PowerShell), "gci | % {}");
        assert_eq!(
            blocks(r#"Write-Output "$(Remove-Item x)""#, Dialect::PowerShell),
            vec!["Remove-Item x"]
        );
        assert!(blocks("echo '$(Remove-Item x)'", Dialect::PowerShell).is_empty());
        assert_eq!(blocks("echo `rm x`", Dialect::Posix), vec!["rm x"]);
        // Sin cerrar también se revisa.
        assert_eq!(blocks("if ($true) { rm x", Dialect::PowerShell), vec!["$true", "rm x"]);
    }

    #[test]
    fn lee_lo_que_va_en_base64() {
        let hidden =
            format!("powershell -EncodedCommand {}", encode("Format-Volume -DriveLetter D"));
        assert!(has_encoded_command(&hidden));
        assert_eq!(encoded_payloads(&hidden), vec!["Format-Volume -DriveLetter D"]);
        assert!(has_encoded_command(&format!("pwsh -enc {}", encode("Get-Date"))));
        assert!(!has_encoded_command("powershell -File script.ps1"));
    }

    #[test]
    fn guarda_el_prefijo_para_si_siempre() {
        assert_eq!(command_prefix(r#"git commit -m "x""#), "git commit");
        assert_eq!(command_prefix("npm run dev -- --port 3"), "npm run dev");
        assert_eq!(command_prefix("node app.js"), "node");
        assert_eq!(command_prefix("& Git status"), "git status");
        assert_eq!(command_prefix("gh pr create --fill"), "gh pr create");
    }
}
