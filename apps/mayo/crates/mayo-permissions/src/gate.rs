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
    /// Salir a la red a leer (buscar, abrir una página).
    Network,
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
            Action::Kill | Action::Network | Action::System | Action::Publish => Vec::new(),
        }
    }

    /// Lo que las reglas no pueden dejar pasar sin preguntar.
    pub fn is_protected(&self) -> bool {
        matches!(
            self,
            Action::Delete { .. }
                | Action::Kill
                | Action::Command { risk: CommandRisk::Dangerous, .. }
        )
    }

    /// ¿Cambia algo (en disco, en el equipo o hacia afuera)?
    fn changes_things(&self, subject: &str) -> bool {
        match self {
            Action::Command { risk, dialect, .. } => {
                *risk != CommandRisk::ReadOnly || is_compound_command(subject, *dialect)
            }
            Action::Write { .. } | Action::Create { .. } | Action::Publish | Action::System => true,
            Action::Read { .. } | Action::Delete { .. } | Action::Kill | Action::Network => false,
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
        Action::Network => false,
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
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Decision {
    pub action: RuleAction,
    /// Por qué se niega (para el modelo y la persona).
    pub reason: Option<String>,
}

impl Decision {
    fn deny(reason: impl Into<String>) -> Self {
        Self { action: RuleAction::Deny, reason: Some(reason.into()) }
    }
}

/// `subject` es lo que se compara con las reglas: el comando o la ruta.
pub fn decide(tool: &str, action: &Action, subject: &str, context: &GateContext<'_>) -> Decision {
    if let Some(hard) = hardline_for(action, subject, context.data_home) {
        return Decision::deny(format!("Nunca hago esto: {hard}."));
    }
    if action.paths().iter().any(|path| path.blocked) {
        return Decision::deny(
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
            return Decision::deny("Una regla de permisos de la persona lo prohíbe.");
        }
        Some(ruled) if !action.is_protected() => result = ruled,
        _ => {}
    }

    if result == RuleAction::Allow && context.tainted && action.changes_things(subject) {
        result = RuleAction::Ask;
    }
    if result == RuleAction::Ask && !context.interactive {
        return Decision::deny(
            "No hay nadie presente para aprobarlo. Busca otra forma que no necesite permiso \
             o deja anotado qué falta.",
        );
    }
    Decision { action: result, reason: None }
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
        Action::Read { target }
            if is_hardline_read_path(&target.path)
                || (in_home(&target.path)
                    && !data_home.is_some_and(|home| home.is_spill(&target.path))) =>
        {
            Some("leer los datos de May-O (tu sesión y tus ajustes)")
        }
        Action::Write { .. } | Action::Create { .. } | Action::Delete { .. }
            if action
                .paths()
                .iter()
                .any(|target| is_hardline_path(&target.path) || in_home(&target.path)) =>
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
        assert!(!needs_approval(&Action::Network, Mode::Manual, false));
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
}
