//! Expresiones regulares con «mirar adelante» y referencias (las tablas del
//! motor de TypeScript las usan), compiladas una vez.

use std::sync::LazyLock;

pub(crate) use fancy_regex::Regex;

pub(crate) type Lazy = LazyLock<Regex>;

/// Compila un patrón escrito en el código: si está mal es un error nuestro,
/// y un test lo detecta al primer uso.
pub(crate) fn compile(pattern: &str) -> Regex {
    Regex::new(pattern).unwrap_or_else(|error| panic!("patrón inválido «{pattern}»: {error}"))
}

macro_rules! lazy_regex {
    ($pattern:expr) => {
        std::sync::LazyLock::new(|| crate::re::compile($pattern))
    };
}
pub(crate) use lazy_regex;

/// ¿Coincide? Si el motor se rinde (texto patológico), **no**: para patrones
/// que conceden algo («esto es de solo lectura»).
pub(crate) fn grants(regex: &Regex, text: &str) -> bool {
    regex.is_match(text).unwrap_or(false)
}

/// ¿Coincide? Si el motor se rinde, **sí**: para patrones que detectan
/// peligro (ante la duda, se pregunta o se niega).
pub(crate) fn detects(regex: &Regex, text: &str) -> bool {
    regex.is_match(text).unwrap_or(true)
}
