//! `mayo`: arma las piezas (configuración, secretos, base, motor) y elige la
//! cara: la TUI, `-p` sin interfaz o un subcomando.
#![allow(clippy::print_stdout, clippy::print_stderr)]

mod account;
mod context;
mod doctor;
mod headless;
mod providers;
mod tui_services;

use std::process::ExitCode;

use clap::{Parser, Subcommand};

use crate::context::Context;

#[derive(Debug, Parser)]
#[command(name = "mayo", version, about = "El agente de May-O en la terminal")]
struct Cli {
    /// Responde a esto y sale, sin interfaz (lee también lo que llegue por stdin).
    #[arg(short = 'p', long = "print", value_name = "MENSAJE")]
    print: Option<String>,

    /// Con -p: un evento JSON por línea en vez de texto.
    #[arg(long, requires = "print")]
    json: bool,

    /// El modelo de esta sesión ("proveedor:modelo").
    #[arg(short, long, global = true)]
    model: Option<String>,

    /// Cuánto pregunta antes de actuar: manual (por defecto) o auto.
    #[arg(long, global = true, value_name = "MODO")]
    mode: Option<String>,

    /// Sigue la última conversación de esta carpeta.
    #[arg(short = 'c', long = "continue")]
    continue_last: bool,

    #[command(subcommand)]
    command: Option<Action>,
}

#[derive(Debug, Subcommand)]
enum Action {
    /// Revisa que todo lo que mayo necesita esté en su sitio.
    Doctor,
    /// Proveedores de IA: ver, conectar y quitar.
    Providers {
        #[command(subcommand)]
        action: Option<ProviderAction>,
    },
    /// Los modelos de un proveedor (sin proveedor: los de tu cuenta de May-O).
    Models { provider: Option<String> },
    /// Entra con tu cuenta de May-O (abre la web para autorizar esta terminal).
    Login {
        /// No abrir el navegador: solo mostrar la dirección (SSH, servidores).
        #[arg(long)]
        no_browser: bool,
    },
    /// Cierra la sesión de May-O en esta terminal.
    Logout,
    /// Con qué cuenta de May-O estás.
    Whoami,
    /// Las conversaciones guardadas de esta carpeta.
    Sessions,
}

#[derive(Debug, Subcommand)]
enum ProviderAction {
    /// El estado de cada proveedor.
    List,
    /// Guarda la clave de un proveedor (se pide sin mostrarla, o llega por stdin).
    Set {
        provider: String,
        /// Otra URL para este proveedor (servidores locales, proxies).
        #[arg(long)]
        base_url: Option<String>,
        /// Elegir este modelo como predeterminado.
        #[arg(long)]
        model: Option<String>,
    },
    /// Quita la clave y la URL propia de un proveedor.
    Remove { provider: String },
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    // `-p --json`: los fallos de antes del motor también acaban en `exit`.
    let json = cli.command.is_none() && cli.print.is_some() && cli.json;
    let runtime = match tokio::runtime::Builder::new_multi_thread().enable_all().build() {
        Ok(runtime) => runtime,
        Err(error) => return headless::startup_failed(&format!("no pude arrancar: {error}"), json),
    };
    let code = runtime.block_on(run(cli));
    // Sin esperar a tareas colgadas (una conexión a medio cerrar no retiene la salida).
    runtime.shutdown_background();
    code
}

async fn run(cli: Cli) -> ExitCode {
    let context = match Context::load(cli.model.clone(), cli.mode.clone()) {
        Ok(context) => context,
        Err(error) if cli.command.is_none() && cli.print.is_some() => {
            return headless::startup_failed(&error.to_string(), cli.json);
        }
        Err(error) => {
            eprintln!("mayo: {error}");
            return ExitCode::FAILURE;
        }
    };
    let result = match cli.command {
        Some(Action::Doctor) => return doctor::run(&context).await,
        Some(Action::Providers { action }) => match action.unwrap_or(ProviderAction::List) {
            ProviderAction::List => providers::list(&context),
            ProviderAction::Set { provider, base_url, model } => {
                providers::set(&context, &provider, base_url, model).await
            }
            ProviderAction::Remove { provider } => providers::remove(&context, &provider),
        },
        Some(Action::Models { provider }) => providers::models(&context, provider.as_deref()).await,
        Some(Action::Login { no_browser }) => account::login(&context, !no_browser).await,
        Some(Action::Logout) => account::logout(&context).await,
        Some(Action::Whoami) => account::whoami(&context).await,
        Some(Action::Sessions) => context.print_sessions(),
        None => match cli.print {
            Some(prompt) => {
                return headless::run(&context, prompt, cli.json, cli.continue_last).await;
            }
            None => context.run_tui(cli.continue_last).await,
        },
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("mayo: {error:#}");
            ExitCode::FAILURE
        }
    }
}
