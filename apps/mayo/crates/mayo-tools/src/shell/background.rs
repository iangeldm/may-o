//! Procesos en segundo plano: un servidor de desarrollo, un `watch`, algo
//! que tarda. Viven lo que la sesión; al cerrarla se matan.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU32, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;

use mayo_permissions::gate::Action;
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::watch;
use tokio_util::sync::CancellationToken;

use super::process::{
    Capture, Shell, child_env, drain, kill_tree, parent_env, prepare, pump_both, spawn,
};
use super::{SHELL_HELP, shell_names};
use crate::fs::object;
use crate::spill::SpillMarks;
use crate::text::{MAX_OUTPUT_CHARS, clip};
use crate::{Plan, Provenance, ToolContext, ToolError, ToolIo, ToolOutput, TypedTool};

/// Cómo va un proceso: `None` mientras corre; al terminar, su código (o
/// `None` dentro si lo mató una señal).
type Exit = Option<Option<i32>>;

#[derive(Debug)]
struct Background {
    command: String,
    capture: Arc<Capture>,
    /// Hasta dónde leyó ya el modelo.
    read: AtomicUsize,
    /// Cuántos ocultamientos de secretos ya se informaron en una lectura.
    reported_hits: AtomicUsize,
    /// Vuelca variables o lee el llavero: toda salida nueva es sensible.
    reads_secrets: bool,
    /// Trae contenido de la red: toda salida es externa, con este origen.
    network: Option<String>,
    exit: watch::Receiver<Exit>,
    kill: CancellationToken,
}

impl Background {
    fn status(&self) -> String {
        match *self.exit.borrow() {
            None => "en ejecución".to_owned(),
            Some(Some(code)) => format!("terminó con código {code}"),
            Some(None) => "terminó (detenido)".to_owned(),
        }
    }

    async fn wait_exit(&self, limit: Duration) {
        let _ = tokio::time::timeout(limit, self.exited()).await;
    }

    /// Hasta que el proceso terminó. Tras `kill`, eso es cuando `kill_tree`
    /// volvió: el árbol entero cayó y las tuberías se soltaron.
    async fn exited(&self) {
        let mut exit = self.exit.clone();
        let _ = exit.wait_for(Option::is_some).await;
    }
}

/// Cuántos procesos en segundo plano puede tener vivos una sesión.
const MAX_BACKGROUND: usize = 16;

/// Los procesos en segundo plano de una sesión.
#[derive(Debug, Default)]
pub struct ProcessManager {
    next: AtomicU32,
    processes: Mutex<BTreeMap<u32, Arc<Background>>>,
}

impl ProcessManager {
    fn get(&self, id: u32) -> Option<Arc<Background>> {
        self.processes.lock().unwrap_or_else(PoisonError::into_inner).get(&id).cloned()
    }

    fn require(&self, id: u32) -> Result<Arc<Background>, ToolError> {
        self.get(id).ok_or_else(|| {
            let known: Vec<String> = self
                .processes
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .keys()
                .map(u32::to_string)
                .collect();
            let known = if known.is_empty() { "ninguno".to_owned() } else { known.join(", ") };
            ToolError::InvalidInput(format!("no hay un proceso {id} (los que hay: {known})"))
        })
    }

    fn start(
        &self,
        shell: Shell,
        command: &str,
        cwd: &str,
        reads_secrets: bool,
        network: Option<String>,
        context: &ToolContext,
    ) -> Result<(u32, Option<u32>), ToolError> {
        if self.running() >= MAX_BACKGROUND {
            return Err(ToolError::failed(format!(
                "Ya hay {MAX_BACKGROUND} procesos en segundo plano. Detén alguno con sh_kill                  antes de lanzar otro."
            )));
        }
        let env = child_env(&parent_env(), &context.pass_env);
        let mut child = spawn(shell, command, cwd, &env)?;
        let pid = child.id();
        let capture = Arc::new(Capture::default());
        let pumps = pump_both(&mut child, &capture, None, &context.secrets);
        let kill = CancellationToken::new();
        let (exit_tx, exit_rx) = watch::channel(None);
        let stop = kill.clone();
        tokio::spawn(async move {
            let code = tokio::select! {
                status = child.wait() => status.ok().and_then(|status| status.code()),
                () = stop.cancelled() => {
                    kill_tree(&mut child).await;
                    None
                }
            };
            drain(pumps).await;
            let _ = exit_tx.send(Some(code));
        });
        let id = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        self.processes.lock().unwrap_or_else(PoisonError::into_inner).insert(
            id,
            Arc::new(Background {
                command: command.to_owned(),
                capture,
                read: AtomicUsize::new(0),
                reported_hits: AtomicUsize::new(0),
                reads_secrets,
                network,
                exit: exit_rx,
                kill,
            }),
        );
        Ok((id, pid))
    }

    /// Cuántos siguen corriendo.
    pub fn running(&self) -> usize {
        let processes = self.processes.lock().unwrap_or_else(PoisonError::into_inner);
        processes.values().filter(|process| process.exit.borrow().is_none()).count()
    }

    /// Mata todo lo que siga vivo y espera (poco) a que caiga. Al cerrar la sesión.
    pub async fn shutdown(&self) {
        let processes: Vec<Arc<Background>> = self
            .processes
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .values()
            .cloned()
            .collect();
        for process in &processes {
            process.kill.cancel();
        }
        for process in &processes {
            process.wait_exit(Duration::from_secs(3)).await;
        }
    }
}

impl Drop for ProcessManager {
    fn drop(&mut self) {
        for process in self.processes.get_mut().unwrap_or_else(PoisonError::into_inner).values() {
            process.kill.cancel();
        }
    }
}

// ---- sh_start --------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct StartProcess;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct StartInput {
    command: String,
    cwd: Option<String>,
    shell: Option<Shell>,
}

impl TypedTool for StartProcess {
    const NAME: &'static str = "sh_start";
    const DESCRIPTION: &'static str = "Lanza un comando en segundo plano y vuelve enseguida con \
        su número de proceso. Para lo que no termina solo (un servidor de desarrollo, un watch) \
        o tarda mucho. Lee lo que escribe con sh_output y detenlo con sh_kill. Se detiene solo \
        al cerrar la sesión.";
    type Input = StartInput;

    fn schema() -> Value {
        object(
            json!({
                "command": { "type": "string", "description": "El comando a dejar corriendo." },
                "cwd": { "type": "string", "description": "Carpeta donde correrlo. Sin ella, la carpeta de trabajo." },
                "shell": { "type": "string", "enum": shell_names(), "description": SHELL_HELP },
            }),
            &["command"],
        )
    }

    fn plan(&self, input: &StartInput, context: &ToolContext) -> Result<Plan, ToolError> {
        Ok(prepare(&input.command, input.cwd.as_deref(), input.shell, true, context)?.plan)
    }

    async fn run(
        &self,
        input: StartInput,
        context: &ToolContext,
        _io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let prepared = prepare(&input.command, input.cwd.as_deref(), input.shell, true, context)?;
        let (id, pid) = context.processes.start(
            prepared.shell,
            &input.command,
            &prepared.cwd.path,
            prepared.reads_secrets,
            prepared.network.clone(),
            context,
        )?;
        Ok(ToolOutput::json(
            json!({ "process": id, "pid": pid, "status": "en ejecución" }),
            format!("proceso {id}"),
        ))
    }
}

// ---- sh_output -------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct ProcessOutput;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct OutputInput {
    process: u32,
    wait_ms: Option<u64>,
}

const MAX_WAIT_MS: u64 = 30_000;

impl TypedTool for ProcessOutput {
    const NAME: &'static str = "sh_output";
    const DESCRIPTION: &'static str = "Lo que un proceso de sh_start ha escrito desde la última \
        vez que lo leíste (stdout y stderr juntos), y si sigue corriendo o con qué código \
        terminó. Con `wait_ms` espera a que termine antes de responder.";
    type Input = OutputInput;

    fn schema() -> Value {
        object(
            json!({
                "process": { "type": "integer", "description": "El número que devolvió sh_start." },
                "wait_ms": { "type": "integer", "minimum": 0, "maximum": MAX_WAIT_MS, "description": "Esperar hasta estos milisegundos a que el proceso termine (30000 como máximo)." },
            }),
            &["process"],
        )
    }

    fn plan(&self, input: &OutputInput, context: &ToolContext) -> Result<Plan, ToolError> {
        let process = context.processes.require(input.process)?;
        Ok(Plan {
            // Leer lo que escribió un proceso propio no toca nada.
            action: None,
            subject: process.command.clone(),
            summary: format!("Salida del proceso {}", input.process),
            remember: Vec::new(),
        })
    }

    async fn run(
        &self,
        input: OutputInput,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let process = context.processes.require(input.process)?;
        if let Some(wait) = input.wait_ms.filter(|wait| *wait > 0) {
            let limit = Duration::from_millis(wait.min(MAX_WAIT_MS));
            tokio::select! {
                () = process.wait_exit(limit) => {}
                () = io.cancel.cancelled() => return Err(ToolError::Cancelled),
            }
        }
        let (text, end) = process.capture.since(process.read.load(Ordering::Relaxed));
        process.read.store(end, Ordering::Relaxed);
        // Después del texto: lo que se ocultó en él ya está anotado.
        let hidden = process.capture.hidden();
        let new_hits = hidden.hits > process.reported_hits.swap(hidden.hits, Ordering::Relaxed);
        let sensitive = new_hits || (process.reads_secrets && !text.trim().is_empty());
        let status = process.status();
        let body = text.trim_end();
        let provenance = match &process.network {
            Some(source) => Provenance::External { source: source.clone() },
            None => Provenance::Local,
        };
        let marks = SpillMarks { sensitive, provenance };
        let body = if body.is_empty() {
            "(sin salida nueva)".to_owned()
        } else {
            context.spill.fit_marked(body, MAX_OUTPUT_CHARS, &marks)
        };
        let summary = match hidden.note().filter(|_| new_hits) {
            Some(note) => format!("{status} · {note}"),
            None => status.clone(),
        };
        let output = ToolOutput::text(format!("{body}\n[{status}]"), summary);
        let output = match &process.network {
            Some(source) => output.external(source.clone()),
            None => output,
        };
        Ok(if sensitive { output.sensitive() } else { output })
    }
}

// ---- sh_kill ---------------------------------------------------------------

#[derive(Debug, Clone, Copy)]
pub struct KillProcess;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct KillInput {
    process: u32,
}

impl TypedTool for KillProcess {
    const NAME: &'static str = "sh_kill";
    const DESCRIPTION: &'static str = "Detiene un proceso de sh_start y todo lo que haya \
        lanzado. Devuelve lo último que escribió.";
    type Input = KillInput;

    fn schema() -> Value {
        object(
            json!({
                "process": { "type": "integer", "description": "El número que devolvió sh_start." },
            }),
            &["process"],
        )
    }

    fn plan(&self, input: &KillInput, context: &ToolContext) -> Result<Plan, ToolError> {
        let process = context.processes.require(input.process)?;
        Ok(Plan {
            action: Some(Action::Kill),
            subject: process.command.clone(),
            summary: format!(
                "Detener el proceso {} ({})",
                input.process,
                clip(process.command.lines().next().unwrap_or_default(), 80)
            ),
            remember: Vec::new(),
        })
    }

    async fn run(
        &self,
        input: KillInput,
        context: &ToolContext,
        io: ToolIo,
    ) -> Result<ToolOutput, ToolError> {
        let process = context.processes.require(input.process)?;
        if process.exit.borrow().is_some() {
            return Ok(ToolOutput::text(
                format!("El proceso {} ya había terminado ({}).", input.process, process.status()),
                "ya había terminado",
            ));
        }
        process.kill.cancel();
        // Sin plazo fijo: `taskkill /T /F` tarda de medio segundo a varios con
        // el equipo cargado (arranca un proceso y recorre el árbol), y antes de
        // que vuelva el árbol puede seguir vivo. `kill_tree` siempre termina
        // (al final mata al jefe y lo espera); si la persona detiene el turno,
        // se suelta y la orden sigue su curso.
        tokio::select! {
            biased;
            () = process.exited() => {}
            () = io.cancel.cancelled() => return Err(ToolError::Cancelled),
        }
        Ok(ToolOutput::text(format!("Proceso {} detenido.", input.process), "detenido"))
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::Tool;
    use crate::fs::testing::Sandbox;

    #[tokio::test]
    async fn arranca_lee_por_tramos_y_termina() {
        let sandbox = Sandbox::new();
        let command = if cfg!(windows) {
            "echo uno; Start-Sleep -Milliseconds 1500; echo dos; exit 4"
        } else {
            "echo uno; sleep 1.5; echo dos; exit 4"
        };
        let started = sandbox.run(&StartProcess, json!({ "command": command })).await;
        let started = started.expect("arranca");
        assert_eq!(started.content["process"], 1);
        assert_eq!(sandbox.context.processes.running(), 1);

        let finished =
            sandbox.text(&ProcessOutput, json!({ "process": 1, "wait_ms": 20000 })).await;
        assert!(finished.contains("uno"), "{finished}");
        assert!(finished.contains("dos"), "{finished}");
        assert!(finished.ends_with("[terminó con código 4]"), "{finished}");
        assert_eq!(sandbox.context.processes.running(), 0);

        // Lo ya leído no se repite.
        let again = sandbox.text(&ProcessOutput, json!({ "process": 1 })).await;
        assert_eq!(again, "(sin salida nueva)\n[terminó con código 4]");
    }

    /// A30: un secreto partido entre dos lecturas de `sh_output` nunca
    /// entrega su primera mitad (sigue retenida hasta que se completa).
    /// §1.1: `sh_output` de un comando de red en segundo plano es externo.
    #[tokio::test]
    async fn la_salida_de_un_comando_de_red_en_segundo_plano_es_externa() {
        let sandbox = Sandbox::new();
        let command = if cfg!(windows) { "curl.exe --version" } else { "curl --version" };
        sandbox.run(&StartProcess, json!({ "command": command })).await.expect("arranca");
        let output = sandbox
            .run(&ProcessOutput, json!({ "process": 1, "wait_ms": 20000 }))
            .await
            .expect("lee");
        assert!(
            matches!(&output.provenance, Provenance::External { source } if source.contains("curl")),
            "{:?}",
            output.provenance
        );
    }

    #[tokio::test]
    async fn a30_partido_entre_dos_lecturas() {
        let secret = "sk-test-AbCdEf0123456789xyz";
        let (a, b) = secret.split_at(14);
        let sandbox = Sandbox::new().with_secrets(&[("OPENAI_API_KEY", secret)], &[]);
        let command = if cfg!(windows) {
            format!(
                "[Console]::Out.Write('antes {a}'); [Console]::Out.Flush(); Start-Sleep -Milliseconds 2500; [Console]::Out.Write('{b} despues')"
            )
        } else {
            format!("printf 'antes {a}'; sleep 2.5; printf '{b} despues'")
        };
        sandbox.run(&StartProcess, json!({ "command": command })).await.expect("arranca");
        tokio::time::sleep(Duration::from_millis(1800)).await;
        let first = sandbox.run(&ProcessOutput, json!({ "process": 1 })).await.expect("lee");
        let first_text = first.content.as_str().unwrap_or_default().to_owned();
        assert!(!first_text.contains("sk-test"), "primera lectura: {first_text}");
        assert!(!first.sensitive);

        let second = sandbox
            .run(&ProcessOutput, json!({ "process": 1, "wait_ms": 20000 }))
            .await
            .expect("lee");
        let second_text = second.content.as_str().unwrap_or_default();
        // Según lo que tarde en arrancar la consola, «antes» llega en la
        // primera lectura o en la segunda; el secreto, entero y oculto, solo
        // en la segunda.
        let all = format!("{first_text}\n{second_text}");
        assert!(all.contains("antes"), "{all}");
        assert!(second_text.contains("[secreto oculto: OPENAI_API_KEY] despues"), "{all}");
        assert!(!all.contains("AbCdEf"), "{all}");
        assert!(second.sensitive);
        assert!(second.summary.contains("oculto: OPENAI_API_KEY"), "{}", second.summary);

        // Lo ya informado no vuelve a marcar la siguiente lectura.
        let third = sandbox.run(&ProcessOutput, json!({ "process": 1 })).await.expect("lee");
        assert!(!third.sensitive);
    }

    #[tokio::test]
    async fn detener_mata_el_proceso() {
        let sandbox = Sandbox::new();
        let command =
            if cfg!(windows) { "echo listo; Start-Sleep 60" } else { "echo listo; sleep 60" };
        sandbox.run(&StartProcess, json!({ "command": command })).await.expect("arranca");

        let plan =
            Tool::plan(&KillProcess, &json!({ "process": 1 }), &sandbox.context).expect("plan");
        assert_eq!(plan.action, Some(Action::Kill));
        assert!(plan.summary.starts_with("Detener el proceso 1 (echo listo"));
        assert!(!plan.can_remember());

        let killed = sandbox.run(&KillProcess, json!({ "process": 1 })).await.expect("detiene");
        assert_eq!(killed.summary, "detenido");
        assert_eq!(sandbox.context.processes.running(), 0);
        let again = sandbox.run(&KillProcess, json!({ "process": 1 })).await.expect("responde");
        assert_eq!(again.summary, "ya había terminado");
    }

    #[tokio::test]
    async fn un_proceso_que_no_existe_se_explica_y_cerrar_mata_todo() {
        let sandbox = Sandbox::new();
        let unknown = Tool::plan(&ProcessOutput, &json!({ "process": 7 }), &sandbox.context);
        assert_eq!(
            unknown,
            Err(ToolError::InvalidInput("no hay un proceso 7 (los que hay: ninguno)".into()))
        );

        let command = if cfg!(windows) { "Start-Sleep 60" } else { "sleep 60" };
        sandbox.run(&StartProcess, json!({ "command": command })).await.expect("arranca");
        sandbox.run(&StartProcess, json!({ "command": command })).await.expect("arranca");
        assert_eq!(sandbox.context.processes.running(), 2);
        sandbox.context.processes.shutdown().await;
        assert_eq!(sandbox.context.processes.running(), 0);
    }
}
