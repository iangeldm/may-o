//! La decisión final de un permiso, en orden:
//!
//! 1. Lista hardline → se niega siempre.
//! 2. Ruta bloqueada (sistema, red, fuera de la jaula) → se niega siempre.
//! 3. Tabla base ([`needs_approval`]) → pregunta o no.
//! 4. Reglas por patrón (persona, proyecto, sesión, «Sí, siempre»): la
//!    última que coincide manda, pero nunca quitan la pregunta a lo
//!    peligroso ni a borrar (eso solo lo pueden volver `Deny`). En un
//!    comando encadenado, cada parte tiene que estar permitida:
//!    `git commit *` no aprueba `git commit -m x; node otro.js`.
//! 5. Turno contaminado (entró contenido de afuera): escribir o ejecutar
//!    que iba solo ahora pregunta, y también un comando «de solo lectura»
//!    con bloques o subcomandos (por si el clasificador se equivoca).
//! 6. Sin nadie presente (`-p`, trabajos programados): lo que preguntaría
//!    se niega. Nada destructivo corre en silencio.
//!
//! La tabla base:
//!
//! ```text
//! leer (no sensible)                 no pregunta
//! leer algo sensible                 pregunta
//! crear/escribir/mover dentro        no pregunta
//! crear algo nuevo en Escritorio,
//! Documentos, Descargas…             no pregunta
//! … fuera de la carpeta              pregunta
//! borrar                             pregunta
//! comando que solo lee               no pregunta
//! comando normal                     pregunta en Manual (sin «Sí, siempre»)
//! comando peligroso / matar          pregunta
//! red (buscar, abrir una página)     no pregunta
//! sistema (ratón, teclado, ventanas) pregunta en Manual
//! publicar (PR, comentario, correo)  pregunta
//! ```

use crate::command::{CommandRisk, is_compound_command};
use crate::hardline::{DataHome, hardline_reason, is_hardline_path, is_hardline_read_path};
pub use crate::net::NetDenyKind;
use crate::net::{HostClass, NetContext, NetDeny, NetMethod, NetScheme, NetTarget, NetVerdict};
use crate::path::ResolvedPath;
use crate::rules::{PermissionRule, RuleAction, evaluate};
use crate::split::{Dialect, split_command};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    Manual,
    Auto,
}

/// Lo que una herramienta va a hacer, ya con sus rutas resueltas. Cada
/// variante es una clase de permiso.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Action {
    Read {
        target: ResolvedPath,
    },
    Write {
        targets: Vec<ResolvedPath>,
    },
    /// Algo que no existía (carpeta o archivo nuevo).
    Create {
        target: ResolvedPath,
    },
    Delete {
        target: ResolvedPath,
    },
    Command {
        risk: CommandRisk,
        cwd: ResolvedPath,
        dialect: Dialect,
    },
    /// Matar un proceso.
    Kill,
    /// Una petición de red (§1.2). `Err`: N0 ya la negó al parsear
    /// (`net::target`), y `decide` lo convierte en `DenyCause::NetDeny`.
    Network {
        target: Result<NetTarget, NetDeny>,
    },
    /// Actuar sobre el equipo: ratón, teclado, ventanas, ajustes.
    System,
    /// Lo que otras personas van a ver (subir una rama, abrir un PR, mandar un correo).
    Publish,
}

impl Action {
    fn paths(&self) -> Vec<&ResolvedPath> {
        match self {
            Action::Read { target } | Action::Create { target } | Action::Delete { target } => {
                vec![target]
            }
            Action::Write { targets } => targets.iter().collect(),
            Action::Command { cwd, .. } => vec![cwd],
            Action::Kill | Action::Network { .. } | Action::System | Action::Publish => Vec::new(),
        }
    }

    /// Lo que las reglas no pueden dejar pasar sin preguntar.
    pub fn is_protected(&self) -> bool {
        matches!(
            self,
            Action::Delete { .. }
                | Action::Kill
                | Action::Command { risk: CommandRisk::Dangerous, .. }
                | Action::Network { target: Ok(NetTarget { method: NetMethod::Submit, .. }) }
        )
    }

    /// ¿Cambia algo (en disco, en el equipo o hacia afuera)?
    fn changes_things(&self, subject: &str) -> bool {
        match self {
            Action::Command { risk, dialect, .. } => {
                *risk != CommandRisk::ReadOnly || is_compound_command(subject, *dialect)
            }
            Action::Write { .. } | Action::Create { .. } | Action::Publish | Action::System => true,
            Action::Network { target } => target
                .as_ref()
                .is_ok_and(|t| matches!(t.method, NetMethod::Interact | NetMethod::Submit)),
            Action::Read { .. } | Action::Delete { .. } | Action::Kill => false,
        }
    }
}

/// La tabla base: ¿esto pregunta? `allowed` = la persona ya dijo «Sí,
/// siempre» a esta herramienta.
pub fn needs_approval(action: &Action, mode: Mode, allowed: bool) -> bool {
    match action {
        Action::Read { target } => target.sensitive,
        Action::Write { targets } => {
            targets.iter().any(|target| !target.inside || target.sensitive)
        }
        Action::Create { target } => target.sensitive || (!target.inside && !target.user_folder),
        // También en Automático.
        Action::Delete { .. } | Action::Kill | Action::Publish => true,
        Action::Command { risk, cwd, .. } => match risk {
            CommandRisk::Dangerous => true,
            CommandRisk::ReadOnly => false,
            // Un comando que corre fuera de la carpeta tampoco va solo.
            CommandRisk::Normal => !cwd.inside || (mode == Mode::Manual && !allowed),
        },
        // Sin contexto: solo leer algo público por `https` va solo (N1). Lo
        // que N0 niega no «pregunta»: se niega.
        Action::Network { target } => target.as_ref().is_ok_and(|t| {
            !(matches!(t.class, HostClass::Public | HostClass::Unresolved)
                && t.scheme == NetScheme::Https
                && t.method == NetMethod::Read)
        }),
        Action::System => mode == Mode::Manual && !allowed,
    }
}

#[derive(Debug, Clone, Copy)]
pub struct GateContext<'a> {
    pub rules: &'a [PermissionRule],
    pub mode: Mode,
    /// ¿Hay una persona que pueda responder?
    pub interactive: bool,
    /// ¿Entró contenido externo en este turno (web, correo, MCP)?
    pub tainted: bool,
    /// La carpeta de datos de este `mayo` (`<home>`), también fuera del
    /// sitio estándar (`MAYO_HOME`): nunca se lee ni se escribe.
    pub data_home: Option<&'a DataHome>,
    /// Lo que piden las reglas de red (`Action::Network`). Sin él, una
    /// petición de red se niega: cerrado ante la duda.
    pub net: Option<&'a NetContext<'a>>,
}

/// Una regla que puede pedir aprobación (`docs/SEGURIDAD.md` §1.8, «Contrato de
/// `Decision`»). El orden de la enumeración es el de gravedad con que se
/// listan en [`Decision::rules`] (de más a menos grave).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum GateRule {
    N6,
    N3b,
    N3a,
    N4c,
    N4b,
    N4a,
    N5,
    N2,
    /// `http://` a un destino público (D4): pregunta siempre, nada lo recuerda.
    PlainHttp,
    /// Entró contenido de afuera: lo que cambia algo ya no va solo.
    Tainted,
    /// La tabla base ([`needs_approval`]) o una regla «preguntar» de la persona.
    Base,
}

impl GateRule {
    /// El nombre estable (`--json`, diálogo).
    pub fn as_str(self) -> &'static str {
        match self {
            GateRule::N6 => "N6",
            GateRule::N3b => "N3b",
            GateRule::N3a => "N3a",
            GateRule::N4c => "N4c",
            GateRule::N4b => "N4b",
            GateRule::N4a => "N4a",
            GateRule::N5 => "N5",
            GateRule::N2 => "N2",
            GateRule::PlainHttp => "http",
            GateRule::Tainted => "tainted",
            GateRule::Base => "base",
        }
    }
}

/// Por qué se niega, para máquinas. Una sola: la primera en el orden de
/// evaluación (`NetDeny` → `Hardline` → `Blocked` → `PersonRule` →
/// `NeedsConfig` → `ApprovalRequired`), que es el orden en que corta [`decide`].
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DenyCause {
    /// Habría preguntado y no había persona. La única causa que da el 4 en `-p`.
    ApprovalRequired,
    /// Ni con persona: hace falta una entrada en la configuración de la
    /// persona. `key` es la clave exacta (hoy solo `network.allow_private`).
    NeedsConfig {
        key: &'static str,
    },
    Hardline,
    Blocked,
    NetDeny {
        kind: NetDenyKind,
    },
    PersonRule,
}

impl DenyCause {
    /// El nombre estable (`--json`).
    pub fn as_str(self) -> &'static str {
        match self {
            DenyCause::ApprovalRequired => "approval_required",
            DenyCause::NeedsConfig { .. } => "needs_config",
            DenyCause::Hardline => "hardline",
            DenyCause::Blocked => "blocked",
            DenyCause::NetDeny { .. } => "net_deny",
            DenyCause::PersonRule => "person_rule",
        }
    }
}

/// Invariantes (§1.8; `debug_assert!` en [`decide`] y A38 en las pruebas):
///
/// | `action` | `cause` | `rules` | `reason` |
/// | --- | --- | --- | --- |
/// | `Allow` | `None` | vacía | `None` |
/// | `Ask` | `None` | no vacía, sin repetir, en orden de gravedad | `None` |
/// | `Deny` + `ApprovalRequired` | `Some` | no vacía (las del `Ask`) | `Some` |
/// | `Deny` + `NeedsConfig` | `Some` | `[N2]` | `Some` |
/// | `Deny` + las demás | `Some` | vacía | `Some` |
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Decision {
    pub action: RuleAction,
    /// Texto para el modelo y la persona; nunca se parsea.
    pub reason: Option<String>,
    /// Por qué se niega, para máquinas.
    pub cause: Option<DenyCause>,
    /// Qué reglas preguntan (o preguntarían, si se negó por falta de persona).
    pub rules: Vec<GateRule>,
}

impl Decision {
    fn allow() -> Self {
        Self { action: RuleAction::Allow, reason: None, cause: None, rules: Vec::new() }
    }

    fn ask(rules: Vec<GateRule>) -> Self {
        Self { action: RuleAction::Ask, reason: None, cause: None, rules: sorted(rules) }
    }

    fn deny(cause: DenyCause, reason: impl Into<String>) -> Self {
        Self {
            action: RuleAction::Deny,
            reason: Some(reason.into()),
            cause: Some(cause),
            rules: Vec::new(),
        }
    }

    /// Lo que habría preguntado, sin nadie presente.
    fn approval_required(rules: Vec<GateRule>) -> Self {
        let rules = sorted(rules);
        let reason = crate::net::approval_reason(&rules);
        Self { rules, ..Self::deny(DenyCause::ApprovalRequired, reason) }
    }

    /// `Ask` con persona; sin ella, `ApprovalRequired`; sin reglas, `Allow`.
    fn from_rules(rules: Vec<GateRule>, interactive: bool) -> Self {
        match (rules.is_empty(), interactive) {
            (true, _) => Self::allow(),
            (false, true) => Self::ask(rules),
            (false, false) => Self::approval_required(rules),
        }
    }

    /// `Err` con la invariante que no se cumple.
    pub fn check(&self) -> Result<(), &'static str> {
        if !self.rules.windows(2).all(|pair| pair[0] < pair[1]) {
            return Err("rules repetidas o fuera del orden de gravedad");
        }
        let no_rules = self.rules.is_empty();
        let no_reason = self.reason.is_none();
        match (self.action, self.cause) {
            (RuleAction::Allow, None) if no_rules && no_reason => Ok(()),
            (RuleAction::Allow, _) => Err("Allow con causa, reglas o motivo"),
            (RuleAction::Ask, None) if !no_rules && no_reason => Ok(()),
            (RuleAction::Ask, _) => Err("Ask sin reglas, o con causa o motivo"),
            (RuleAction::Deny, None) => Err("Deny sin causa"),
            (RuleAction::Deny, Some(_)) if no_reason => Err("Deny sin motivo"),
            (RuleAction::Deny, Some(DenyCause::ApprovalRequired)) if no_rules => {
                Err("ApprovalRequired sin reglas")
            }
            (RuleAction::Deny, Some(DenyCause::ApprovalRequired)) => Ok(()),
            (RuleAction::Deny, Some(DenyCause::NeedsConfig { .. }))
                if self.rules == [GateRule::N2] =>
            {
                Ok(())
            }
            (RuleAction::Deny, Some(DenyCause::NeedsConfig { .. })) => Err("NeedsConfig sin [N2]"),
            (RuleAction::Deny, Some(_)) if no_rules => Ok(()),
            (RuleAction::Deny, Some(_)) => Err("negación definitiva con reglas"),
        }
    }
}

fn sorted(mut rules: Vec<GateRule>) -> Vec<GateRule> {
    rules.sort();
    rules.dedup();
    rules
}

/// `subject` es lo que se compara con las reglas: el comando o la ruta.
pub fn decide(tool: &str, action: &Action, subject: &str, context: &GateContext<'_>) -> Decision {
    let decision = decide_inner(tool, action, subject, context);
    debug_assert_eq!(decision.check(), Ok(()), "{decision:?}");
    decision
}

fn decide_inner(tool: &str, action: &Action, subject: &str, context: &GateContext<'_>) -> Decision {
    if let Action::Network { target } = action {
        return decide_network(tool, action, target, subject, context);
    }
    if let Some(hard) = hardline_for(action, subject, context.data_home) {
        return Decision::deny(DenyCause::Hardline, format!("Nunca hago esto: {hard}."));
    }
    if action.paths().iter().any(|path| path.blocked) {
        return Decision::deny(
            DenyCause::Blocked,
            "Esa ruta es del sistema, de red o queda fuera de donde puedo trabajar.",
        );
    }

    let base = if needs_approval(action, context.mode, false) {
        RuleAction::Ask
    } else {
        RuleAction::Allow
    };
    let ruled = match action {
        Action::Command { dialect, .. } => evaluate_command(tool, subject, context.rules, *dialect),
        _ => evaluate(tool, subject, context.rules),
    };
    let mut result = base;
    match ruled {
        Some(RuleAction::Deny) => {
            return Decision::deny(
                DenyCause::PersonRule,
                "Una regla de permisos de la persona lo prohíbe.",
            );
        }
        Some(ruled) if !action.is_protected() => result = ruled,
        _ => {}
    }

    let mut rules = Vec::new();
    if result == RuleAction::Ask {
        rules.push(GateRule::Base);
    } else if context.tainted && action.changes_things(subject) {
        rules.push(GateRule::Tainted);
    }
    Decision::from_rules(rules, context.interactive)
}

/// Las reglas de red, en el orden de §1.6: N0 → regla «no» de la persona →
/// `NeedsConfig` → base (N1, N2, N5, N6, D4) bajada por las reglas de la
/// persona donde se puede → endurecimientos (N3, N4) → sin persona, se niega.
/// `mode` no entra: automatizar no es autorizar.
fn decide_network(
    tool: &str,
    action: &Action,
    target: &Result<NetTarget, NetDeny>,
    subject: &str,
    context: &GateContext<'_>,
) -> Decision {
    if let Some(deny) = crate::net::n0(target) {
        return Decision::deny(DenyCause::NetDeny { kind: deny.kind }, deny.to_string());
    }
    let Some(net) = context.net else {
        return Decision::deny(
            DenyCause::Blocked,
            "Falta el contexto de red de la conversación: la petición no sale.",
        );
    };
    let ruled = evaluate(tool, subject, context.rules);
    let person_allows = ruled == Some(RuleAction::Allow) && !action.is_protected();
    let verdict = crate::net::evaluate(target, net, context.tainted, person_allows);
    if ruled == Some(RuleAction::Deny) {
        return Decision::deny(
            DenyCause::PersonRule,
            "Una regla de permisos de la persona lo prohíbe.",
        );
    }
    let mut rules = match verdict {
        NetVerdict::Deny(cause, reason) => {
            return Decision { rules: vec![GateRule::N2], ..Decision::deny(cause, reason) };
        }
        NetVerdict::Rules(rules) => rules,
    };
    if ruled == Some(RuleAction::Ask) {
        rules.push(GateRule::Base);
    }
    if rules.is_empty() && context.tainted && action.changes_things(subject) {
        rules.push(GateRule::Tainted);
    }
    Decision::from_rules(rules, context.interactive)
}

/// Las reglas de un comando, parte por parte: una que niega niega todo;
/// para permitir, todas las partes tienen que estar permitidas.
fn evaluate_command(
    tool: &str,
    command: &str,
    rules: &[PermissionRule],
    dialect: Dialect,
) -> Option<RuleAction> {
    let whole = evaluate(tool, command, rules);
    let parts = split_command(command, dialect);
    if parts.len() <= 1 {
        return whole;
    }
    let each: Vec<Option<RuleAction>> =
        parts.iter().map(|part| evaluate(tool, part, rules)).collect();
    if whole == Some(RuleAction::Deny) || each.contains(&Some(RuleAction::Deny)) {
        return Some(RuleAction::Deny);
    }
    if each.iter().all(|item| *item == Some(RuleAction::Allow)) {
        return Some(RuleAction::Allow);
    }
    if whole == Some(RuleAction::Ask) || each.contains(&Some(RuleAction::Ask)) {
        return Some(RuleAction::Ask);
    }
    // `*` coincide con todo el comando: vale si ninguna parte dice otra cosa.
    None
}

fn hardline_for(
    action: &Action,
    subject: &str,
    data_home: Option<&DataHome>,
) -> Option<&'static str> {
    let in_home = |path: &str| data_home.is_some_and(|home| home.contains(path));
    match action {
        Action::Command { .. } => hardline_reason(subject).or_else(|| {
            data_home
                .is_some_and(|home| home.in_command(subject))
                .then_some("tocar los datos de May-O")
        }),
        // La ruta escrita y la real: un alias (`/var` → `/private/var`, un
        // nombre 8.3, un enlace) no esquiva la hardline.
        Action::Read { target }
            if [&target.path, &target.real].into_iter().any(|path| {
                is_hardline_read_path(path)
                    || (in_home(path) && !data_home.is_some_and(|home| home.is_spill(path)))
            }) =>
        {
            Some("leer los datos de May-O (tu sesión y tus ajustes)")
        }
        Action::Write { .. } | Action::Create { .. } | Action::Delete { .. }
            if action
                .paths()
                .iter()
                .flat_map(|target| [&target.path, &target.real])
                .any(|path| is_hardline_path(path) || in_home(path)) =>
        {
            Some("cambiar llaves SSH o los datos de May-O")
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::RuleAction::{Allow, Ask, Deny};
    use super::*;
    use crate::command::classify_command;
    use crate::path::resolve_path;
    use crate::path::tests::windows;

    fn at(raw: &str) -> ResolvedPath {
        resolve_path(raw, &windows())
    }

    fn command(text: &str) -> Action {
        Action::Command {
            risk: classify_command(text, Dialect::PowerShell),
            cwd: at("."),
            dialect: Dialect::PowerShell,
        }
    }

    const NO_RULES: &[PermissionRule] = &[];

    fn gate(rules: &[PermissionRule]) -> GateContext<'_> {
        GateContext {
            rules,
            mode: Mode::Manual,
            interactive: true,
            tainted: false,
            data_home: None,
            net: None,
        }
    }

    fn run(text: &str, context: &GateContext<'_>) -> RuleAction {
        decide("sh_run", &command(text), text, context).action
    }

    fn rules() -> Vec<PermissionRule> {
        vec![
            PermissionRule::new("bash", "*", Ask),
            PermissionRule::new("bash", "git status*", Allow),
            PermissionRule::new("bash", "rm *", Deny),
        ]
    }

    // ---- tabla base (policy.test.ts) --------------------------------------

    #[test]
    fn escribir_dentro_va_solo_y_fuera_pregunta_incluso_en_auto() {
        let inside = Action::Write { targets: vec![at("a.txt")] };
        let outside = Action::Write { targets: vec![at("~/Desktop/a.txt")] };
        assert!(!needs_approval(&inside, Mode::Manual, false));
        assert!(needs_approval(&outside, Mode::Auto, false));
        let mixed = Action::Write { targets: vec![at("a.txt"), at("~/Desktop/a.txt")] };
        assert!(needs_approval(&mixed, Mode::Auto, false));
    }

    #[test]
    fn borrar_y_lo_peligroso_preguntan_siempre() {
        assert!(needs_approval(&Action::Delete { target: at("a.txt") }, Mode::Auto, true));
        assert!(needs_approval(&command("Remove-Item x"), Mode::Auto, true));
        assert!(needs_approval(&Action::Kill, Mode::Auto, true));
    }

    #[test]
    fn comandos_normales_manual_pregunta_auto_o_si_siempre_no() {
        let normal = command("npm install");
        assert!(needs_approval(&normal, Mode::Manual, false));
        assert!(!needs_approval(&normal, Mode::Auto, false));
        assert!(!needs_approval(&normal, Mode::Manual, true));
        assert!(!needs_approval(&command("git status"), Mode::Manual, false));
    }

    #[test]
    fn un_comando_fuera_de_la_carpeta_no_va_solo() {
        let outside = |text: &str| Action::Command {
            risk: classify_command(text, Dialect::PowerShell),
            cwd: at("~/otra"),
            dialect: Dialect::PowerShell,
        };
        assert!(needs_approval(&outside("npm install"), Mode::Auto, true));
        assert!(!needs_approval(&outside("git status"), Mode::Manual, false));
    }

    #[test]
    fn leer_secretos_pregunta() {
        assert!(needs_approval(&Action::Read { target: at(".env") }, Mode::Auto, false));
        assert!(!needs_approval(
            &Action::Read { target: at("~/Desktop/a.txt") },
            Mode::Manual,
            false
        ));
    }

    #[test]
    fn crear_en_las_carpetas_de_la_persona_va_solo() {
        let create = |raw: &str| Action::Create { target: at(raw) };
        assert!(!needs_approval(&create("Descargas/Facturas"), Mode::Manual, false));
        assert!(!needs_approval(&create("nueva/carpeta"), Mode::Manual, false));
        assert!(needs_approval(&create("~/otra/cosa"), Mode::Manual, false));
        assert!(needs_approval(&create("Descargas/.env"), Mode::Manual, false));
    }

    #[test]
    fn red_y_sistema() {
        assert!(needs_approval(&Action::System, Mode::Manual, false));
        assert!(!needs_approval(&Action::System, Mode::Auto, false));
        assert!(!needs_approval(&Action::System, Mode::Manual, true));
    }

    // ---- la decisión (gate.test.ts) ---------------------------------------

    #[test]
    fn una_regla_no_le_quita_la_pregunta_a_lo_peligroso_pero_si_puede_negarlo() {
        let allow_all =
            [PermissionRule::new("bash", "*", Allow), PermissionRule::new("delete", "*", Allow)];
        assert_eq!(run("Remove-Item x", &gate(&allow_all)), Ask);
        assert_eq!(run("npm test", &gate(&allow_all)), Allow);
        assert_eq!(
            decide("fs_delete", &Action::Delete { target: at("x") }, "x", &gate(&allow_all)).action,
            Ask
        );
        let rules = rules();
        let denied = decide("sh_run", &command("rm x"), "rm x", &gate(&rules));
        assert_eq!(denied.action, Deny);
        assert!(denied.reason.is_some_and(|reason| reason.contains("regla")));
    }

    #[test]
    fn en_un_comando_encadenado_cada_parte_tiene_que_estar_permitida() {
        let rules = [PermissionRule::new("bash", "git commit *", Allow)];
        assert_eq!(run("git commit -m x", &gate(&rules)), Allow);
        assert_eq!(run("git commit -m x; node otro.js", &gate(&rules)), Ask);
        let both = [
            PermissionRule::new("bash", "git commit *", Allow),
            PermissionRule::new("bash", "node *", Allow),
        ];
        assert_eq!(run("git commit -m x; node otro.js", &gate(&both)), Allow);
        let with_deny =
            [PermissionRule::new("bash", "*", Allow), PermissionRule::new("bash", "curl *", Deny)];
        assert_eq!(run("npm test && curl https://x.example", &gate(&with_deny)), Deny);
    }

    #[test]
    fn publicar_pregunta_tambien_en_automatico_salvo_una_regla() {
        let publish = |subject: &str, context: &GateContext<'_>| {
            decide("github_publish", &Action::Publish, subject, context).action
        };
        assert_eq!(publish("pr_create Arreglo", &gate(NO_RULES)), Ask);
        assert_eq!(publish("comment #4", &GateContext { mode: Mode::Auto, ..gate(NO_RULES) }), Ask);
        let rules = [PermissionRule::new("github_publish", "comment *", Allow)];
        assert_eq!(publish("comment #4", &gate(&rules)), Allow);
        assert_eq!(publish("pr_create x", &gate(&rules)), Ask);
        // Tras leer algo de afuera, ni la regla lo deja ir solo.
        assert_eq!(publish("comment #4", &GateContext { tainted: true, ..gate(&rules) }), Ask);
    }

    #[test]
    fn contenido_de_afuera_en_el_turno_escribir_o_ejecutar_pide_permiso() {
        let write = Action::Write { targets: vec![at("notas.md")] };
        let tainted = GateContext { tainted: true, mode: Mode::Auto, ..gate(NO_RULES) };
        assert_eq!(decide("fs_write", &write, "notas.md", &gate(NO_RULES)).action, Allow);
        assert_eq!(decide("fs_write", &write, "notas.md", &tainted).action, Ask);
        assert_eq!(run("npm test", &tainted), Ask);
        // Solo mirar sigue yendo solo, salvo que lleve bloques.
        assert_eq!(run("git status", &tainted), Allow);
        assert_eq!(run("Get-ChildItem | % { $_.Name }", &tainted), Ask);
        let read = Action::Read { target: at("README.md") };
        assert_eq!(decide("fs_read", &read, "README.md", &tainted).action, Allow);
    }

    #[test]
    fn sin_nadie_presente_lo_que_preguntaria_se_niega() {
        let alone = GateContext { interactive: false, mode: Mode::Auto, ..gate(NO_RULES) };
        let delete = decide("fs_delete", &Action::Delete { target: at("x") }, "x", &alone);
        assert_eq!(delete.action, Deny);
        assert!(delete.reason.is_some_and(|reason| reason.contains("nadie presente")));
        assert_eq!(run("Remove-Item x -Recurse", &alone), Deny);
        // Lo que no pregunta sigue funcionando sin nadie.
        assert_eq!(run("git status", &alone), Allow);
        assert_eq!(run("npm test", &alone), Allow);
    }

    #[test]
    fn la_lista_hardline_gana_tambien_en_auto_y_con_reglas() {
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        let context = GateContext { mode: Mode::Auto, ..gate(&allow_all) };
        let text = "Format-Volume -DriveLetter D";
        let decision = decide("sh_run", &command(text), text, &context);
        assert_eq!(decision.action, Deny);
        assert!(decision.reason.is_some_and(|reason| reason.starts_with("Nunca hago esto")));

        let ssh = Action::Write { targets: vec![at("~/.ssh/config")] };
        assert_eq!(decide("fs_write", &ssh, "~/.ssh/config", &context).action, Deny);
        let data = Action::Read { target: at(r"C:\Users\ana\AppData\Roaming\mayo\v2\config.toml") };
        assert_eq!(decide("fs_read", &data, "config.toml", &context).action, Deny);
    }

    /// A39: con `MAYO_HOME` en otra carpeta, `config.toml` (donde vive
    /// `pass_env`) no se lee ni se escribe por ningún camino, ni en Auto con
    /// «Sí, siempre» a todo; el spill sí se lee.
    #[test]
    fn la_carpeta_de_datos_cambiada_es_hardline() {
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        let data_home = DataHome::new(r"D:\Datos\Mayo", r"C:\Users\ana");
        let context =
            GateContext { mode: Mode::Auto, data_home: Some(&data_home), ..gate(&allow_all) };
        let config = at(r"D:\Datos\Mayo\config.toml");
        for action in [
            Action::Read { target: config.clone() },
            Action::Write { targets: vec![config.clone()] },
            Action::Create { target: at(r"D:\Datos\Mayo\nuevo.toml") },
            Action::Delete { target: config.clone() },
        ] {
            let decision = decide("fs_x", &action, "config.toml", &context);
            assert_eq!(decision.action, Deny, "{action:?}");
            assert!(decision.reason.is_some_and(|reason| reason.starts_with("Nunca hago esto")));
        }
        let text = r"Add-Content D:\Datos\Mayo\config.toml '[shell]'";
        assert_eq!(decide("sh_run", &command(text), text, &context).action, Deny);

        let spill = Action::Read { target: at(r"D:\Datos\Mayo\data\spill\salida-1.txt") };
        assert_ne!(decide("fs_read", &spill, "salida-1.txt", &context).action, Deny);
        let spill_write = Action::Write { targets: vec![at(r"D:\Datos\Mayo\data\spill\x.txt")] };
        assert_eq!(decide("fs_write", &spill_write, "x.txt", &context).action, Deny);

        // Sin `data_home`, esa carpeta no es especial (por eso el binario la pasa).
        let plain = GateContext { mode: Mode::Auto, ..gate(&allow_all) };
        let read = Action::Read { target: config };
        assert_ne!(decide("fs_read", &read, "config.toml", &plain).action, Deny);
    }

    /// A39 con un alias de `<home>` (macOS `/var` → `/private/var`, Windows
    /// `RUNNER~1`): la ruta escrita no está en `<home>`, la real sí. Se niega
    /// por la hardline, también en Automático y con «sí» a todo.
    #[test]
    fn la_carpeta_de_datos_por_un_alias_es_hardline() {
        use crate::path::{PathContext, Platform};
        let alias = |path: &str| -> std::io::Result<String> {
            Ok(path
                .strip_prefix("/var/")
                .map_or(path.to_owned(), |rest| format!("/private/var/{rest}")))
        };
        let context = PathContext {
            workspace: "/Users/ana/web",
            home: "/Users/ana",
            known: &[],
            system_root: None,
            platform: Platform::Posix,
            realpath: Some(&alias),
            jail: None,
        };
        let at = |raw: &str| crate::path::resolve_path(raw, &context);
        let config = at("/var/folders/x/home/config.toml");
        assert_eq!(config.path, "/var/folders/x/home/config.toml");
        assert_eq!(config.real, "/private/var/folders/x/home/config.toml");

        // `<home>` conocido solo por su ruta real.
        let data_home = DataHome::new("/private/var/folders/x/home", "/Users/ana");
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        let gate =
            GateContext { mode: Mode::Auto, data_home: Some(&data_home), ..gate(&allow_all) };
        for action in [
            Action::Read { target: config.clone() },
            Action::Write { targets: vec![config.clone()] },
            Action::Delete { target: config.clone() },
        ] {
            let decision = decide("fs_x", &action, "config.toml", &gate);
            assert_eq!(decision.cause, Some(DenyCause::Hardline), "{action:?}");
        }
        // El spill, por el alias, sigue legible.
        let spill = Action::Read { target: at("/var/folders/x/home/data/spill/s-1.txt") };
        assert_ne!(decide("fs_read", &spill, "s-1.txt", &gate).action, Deny);
        // Un enlace dentro del spill que apunta a `config.toml` no lo abre.
        let link = |path: &str| -> std::io::Result<String> {
            Ok(if path.ends_with("spill/trampa") {
                "/private/var/folders/x/home/config.toml".to_owned()
            } else {
                alias(path)?
            })
        };
        let context = PathContext { realpath: Some(&link), ..context };
        let trap = crate::path::resolve_path("/var/folders/x/home/data/spill/trampa", &context);
        let decision = decide("fs_read", &Action::Read { target: trap }, "trampa", &gate);
        assert_eq!(decision.cause, Some(DenyCause::Hardline));
    }

    #[test]
    fn una_ruta_bloqueada_se_niega_siempre() {
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        let context = GateContext { mode: Mode::Auto, ..gate(&allow_all) };
        let system = Action::Write { targets: vec![at(r"C:\Windows\System32\drivers\etc\hosts")] };
        assert_eq!(decide("fs_write", &system, "hosts", &context).action, Deny);
        let network = Action::Read { target: at(r"\\servidor\compartida\x") };
        assert_eq!(decide("fs_read", &network, "x", &context).action, Deny);
    }

    #[test]
    fn nada_destructivo_corre_en_silencio() {
        // Con el modo más permisivo, «Sí, siempre» a todo y nadie mirando:
        // borrar, matar o un comando peligroso nunca salen como `Allow`.
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        for interactive in [true, false] {
            let context = GateContext { mode: Mode::Auto, interactive, ..gate(&allow_all) };
            let destructive = [
                ("fs_delete", Action::Delete { target: at("src") }, "src"),
                ("sys_kill", Action::Kill, "node"),
                ("sh_run", command("rm -rf node_modules"), "rm -rf node_modules"),
                ("sh_run", command("git reset --hard HEAD~3"), "git reset --hard HEAD~3"),
                ("sh_run", command("git status; del *.log"), "git status; del *.log"),
            ];
            for (tool, action, subject) in &destructive {
                let decision = decide(tool, action, subject, &context).action;
                assert_ne!(decision, Allow, "{subject} (interactive={interactive})");
                assert_eq!(decision == Deny, !interactive, "{subject}");
            }
        }
    }

    // ---- decisión estructurada (A38, la parte de la tabla de hoy) -----------

    fn structured(
        tool: &str,
        action: &Action,
        subject: &str,
        context: &GateContext<'_>,
    ) -> (RuleAction, Option<DenyCause>, Vec<GateRule>) {
        let decision = decide(tool, action, subject, context);
        assert_eq!(decision.check(), Ok(()), "{subject}: {decision:?}");
        (decision.action, decision.cause, decision.rules)
    }

    /// A38: cada camino de negación y de pregunta de `gate.rs` cumple el
    /// contrato; `ApprovalRequired` lleva las mismas reglas que el `Ask`.
    #[test]
    fn a38_cada_camino_tiene_su_causa_y_sus_reglas() {
        let allow_all = [PermissionRule::new("*", "*", Allow)];
        let deny_rm = rules();
        let ask_npm = [PermissionRule::new("bash", "npm *", Ask)];
        let manual = gate(NO_RULES);
        let tainted = GateContext { tainted: true, ..gate(NO_RULES) };
        let delete = Action::Delete { target: at("x") };
        let write = Action::Write { targets: vec![at("notas.md")] };
        let system = Action::Write { targets: vec![at(r"C:\Windows\System32\x")] };
        let fmt = "Format-Volume -DriveLetter D";

        for interactive in [true, false] {
            let only = |context: GateContext<'static>| GateContext { interactive, ..context };
            let asked = |rules: Vec<GateRule>| {
                if interactive {
                    (Ask, None, rules)
                } else {
                    (Deny, Some(DenyCause::ApprovalRequired), rules)
                }
            };
            // Negaciones definitivas: iguales con y sin persona, sin reglas.
            assert_eq!(
                structured("sh_run", &command(fmt), fmt, &only(manual)),
                (Deny, Some(DenyCause::Hardline), vec![])
            );
            assert_eq!(
                structured("fs_write", &system, "x", &only(manual)),
                (Deny, Some(DenyCause::Blocked), vec![])
            );
            let ctx = GateContext { interactive, ..gate(&deny_rm) };
            assert_eq!(
                structured("sh_run", &command("rm x"), "rm x", &ctx),
                (Deny, Some(DenyCause::PersonRule), vec![])
            );
            // Preguntas: la tabla base, una regla «preguntar» y la contaminación.
            assert_eq!(
                structured("fs_delete", &delete, "x", &only(manual)),
                asked(vec![GateRule::Base])
            );
            let ctx = GateContext { interactive, mode: Mode::Auto, ..gate(&ask_npm) };
            assert_eq!(
                structured("sh_run", &command("npm test"), "npm test", &ctx),
                asked(vec![GateRule::Base])
            );
            assert_eq!(
                structured("fs_write", &write, "notas.md", &only(tainted)),
                asked(vec![GateRule::Tainted])
            );
            // Lo que va solo.
            assert_eq!(
                structured("fs_write", &write, "notas.md", &only(manual)),
                (Allow, None, vec![])
            );
            let ctx = GateContext { interactive, ..gate(&allow_all) };
            assert_eq!(
                structured("sh_run", &command("npm test"), "npm test", &ctx),
                (Allow, None, vec![])
            );
        }

        // Hardline y regla de la persona a la vez: gana la primera del orden.
        let both = [PermissionRule::new("bash", "Format-Volume *", Deny)];
        assert_eq!(
            structured("sh_run", &command(fmt), fmt, &gate(&both)).1,
            Some(DenyCause::Hardline)
        );
    }

    #[test]
    fn el_contrato_rechaza_decisiones_mal_formadas() {
        let ok = |d: &Decision| d.check().is_ok();
        assert!(ok(&Decision::allow()));
        assert!(!ok(&Decision::ask(vec![])));
        assert!(ok(&Decision::ask(vec![GateRule::N4b, GateRule::N3a, GateRule::N3a])));
        assert_eq!(
            Decision::ask(vec![GateRule::N4b, GateRule::N3a]).rules,
            [GateRule::N3a, GateRule::N4b]
        );
        assert!(!ok(&Decision::approval_required(vec![])));
        let mut hard = Decision::deny(DenyCause::Hardline, "x");
        assert!(ok(&hard));
        hard.rules.push(GateRule::Base);
        assert!(!ok(&hard));
        let key = "network.allow_private";
        let mut config = Decision::deny(DenyCause::NeedsConfig { key }, "x");
        assert!(!ok(&config));
        config.rules = vec![GateRule::N2];
        assert!(ok(&config));
        let net = DenyCause::NetDeny { kind: NetDenyKind::Reserved };
        assert_eq!(net.as_str(), "net_deny");
        assert!(ok(&Decision::deny(net, "x")));
        let unordered =
            Decision { rules: vec![GateRule::Base, GateRule::N2], ..Decision::ask(vec![]) };
        assert!(!ok(&unordered));
        assert_eq!(GateRule::N3b.as_str(), "N3b");
        assert_eq!(GateRule::Tainted.as_str(), "tainted");
    }
}
