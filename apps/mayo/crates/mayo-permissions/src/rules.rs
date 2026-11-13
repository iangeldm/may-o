//! Reglas de permisos por patrón: `{ permiso, patrón, acción }`. Se juntan
//! en capas (perfil → persona → proyecto → sesión → «Sí, siempre») y gana la
//! **última** que coincide. Sin regla, decide la tabla base (`gate`).
//!
//! Origen: el modelo de reglas (capas, gana la última) viene del motor de
//! TypeScript, que lo adaptó de opencode (MIT, © 2025 opencode,
//! `packages/opencode/src/permission/index.ts`). Ver `THIRD_PARTY_NOTICES.md`.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RuleAction {
    Allow,
    Ask,
    Deny,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PermissionRule {
    /// Herramienta o grupo (`bash`, `edit`, `read`, `fs_delete`, `gmail__send`…).
    pub permission: String,
    /// Lo que se compara: el comando, la ruta o `*`.
    pub pattern: String,
    pub action: RuleAction,
}

impl PermissionRule {
    pub fn new(permission: &str, pattern: &str, action: RuleAction) -> Self {
        Self { permission: permission.to_owned(), pattern: pattern.to_owned(), action }
    }
}

/// Grupos que la persona escribe → herramientas reales.
const GROUPS: &[(&str, &[&str])] = &[
    ("bash", &["sh_run", "sh_start"]),
    ("shell", &["sh_run", "sh_start"]),
    ("edit", &["fs_edit", "fs_multi_edit", "fs_write", "apply_patch"]),
    ("write", &["fs_write", "fs_mkdir", "fs_copy", "fs_move", "apply_patch", "image_generate"]),
    ("read", &["fs_read", "fs_list", "fs_find", "fs_grep", "fs_info", "lsp", "vision_analyze"]),
    ("delete", &["fs_delete"]),
];

/// La acción de la última regla que coincide (o `None` si ninguna).
pub fn evaluate(tool: &str, subject: &str, rules: &[PermissionRule]) -> Option<RuleAction> {
    rules
        .iter()
        .rev()
        .find(|rule| applies_to(&rule.permission, tool) && wildcard(&rule.pattern, subject))
        .map(|rule| rule.action)
}

/// Una herramienta con `"*": deny` ni se le muestra al modelo.
pub fn is_hidden(tool: &str, rules: &[PermissionRule]) -> bool {
    rules
        .iter()
        .rev()
        .find(|rule| rule.pattern == "*" && applies_to(&rule.permission, tool))
        .is_some_and(|rule| rule.action == RuleAction::Deny)
}

fn applies_to(permission: &str, tool: &str) -> bool {
    let name = permission.to_lowercase();
    let tool_lower = tool.to_lowercase();
    if name == "*" || name == tool_lower {
        return true;
    }
    if GROUPS.iter().any(|(group, tools)| *group == name && tools.contains(&tool)) {
        return true;
    }
    name.strip_suffix('*').is_some_and(|prefix| tool_lower.starts_with(prefix))
}

/// `*` = cualquier cosa; sin distinguir mayúsculas ni el tipo de barra.
pub fn wildcard(pattern: &str, subject: &str) -> bool {
    let normalize = |text: &str| text.replace('\\', "/").to_lowercase();
    let pattern = normalize(pattern);
    let subject = normalize(subject);
    let subject = subject.trim();
    let pieces: Vec<&str> = pattern.split('*').collect();
    let [first, middle @ .., last] = pieces.as_slice() else {
        // Sin `*`: tiene que ser igual.
        return pattern == subject;
    };
    let Some(rest) = subject.strip_prefix(first) else { return false };
    let mut rest = rest;
    for piece in middle {
        match rest.find(piece) {
            Some(at) => rest = &rest[at + piece.len()..],
            None => return false,
        }
    }
    rest.ends_with(last)
}

#[cfg(test)]
mod tests {
    use super::RuleAction::{Allow, Ask, Deny};
    use super::*;

    fn rules() -> Vec<PermissionRule> {
        vec![
            PermissionRule::new("bash", "*", Ask),
            PermissionRule::new("bash", "git status*", Allow),
            PermissionRule::new("bash", "rm *", Deny),
            PermissionRule::new("edit", "*", Allow),
            PermissionRule::new("edit", "*.env*", Ask),
            PermissionRule::new("gmail__send", "*", Deny),
        ]
    }

    #[test]
    fn gana_la_ultima_que_coincide() {
        let rules = rules();
        assert_eq!(evaluate("sh_run", "git status --short", &rules), Some(Allow));
        assert_eq!(evaluate("sh_run", "npm test", &rules), Some(Ask));
        assert_eq!(evaluate("sh_run", "rm x", &rules), Some(Deny));
        assert_eq!(evaluate("fs_edit", "C:/x/.env.local", &rules), Some(Ask));
        assert_eq!(evaluate("fs_edit", "src/app.ts", &rules), Some(Allow));
        assert_eq!(evaluate("fs_read", "x", &rules), None);
    }

    #[test]
    fn una_herramienta_negada_del_todo_se_esconde() {
        let rules = rules();
        assert!(is_hidden("gmail__send", &rules));
        assert!(!is_hidden("sh_run", &rules));
        // Una regla posterior la vuelve a mostrar.
        let mut reopened = rules.clone();
        reopened.push(PermissionRule::new("gmail__send", "*", Ask));
        assert!(!is_hidden("gmail__send", &reopened));
    }

    #[test]
    fn comodines() {
        assert!(wildcard("src/*", r"SRC\app.ts"));
        assert!(wildcard("*", "lo que sea\ncon líneas"));
        assert!(wildcard("git * --short", "git status --short"));
        assert!(wildcard("a*b*c", "a--b--c"));
        assert!(!wildcard("a*b*c", "a--c--b"));
        assert!(!wildcard("git status", "git status --short"));
        assert!(wildcard("git status", "  GIT STATUS  "));
        // Los trozos no se pisan: «ab» no vale para «a*b*b».
        assert!(!wildcard("a*b*b", "ab"));
        // Sin sorpresas con caracteres de expresiones regulares.
        assert!(wildcard("a.b(c)*", "a.b(c)d"));
        assert!(!wildcard("a.b", "axb"));
    }

    #[test]
    fn grupos_y_prefijos_de_herramienta() {
        let rules = vec![
            PermissionRule::new("gmail__*", "*", Ask),
            PermissionRule::new("delete", "*", Deny),
            PermissionRule::new("*", "*secreto*", Deny),
        ];
        assert_eq!(evaluate("gmail__send", "hola", &rules), Some(Ask));
        assert_eq!(evaluate("fs_delete", "x", &rules), Some(Deny));
        assert_eq!(evaluate("fs_read", "mi-secreto.txt", &rules), Some(Deny));
        assert_eq!(evaluate("fs_read", "notas.txt", &rules), None);
    }
}
