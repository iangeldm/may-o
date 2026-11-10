const IDENTITY: &str = include_str!("../prompts/identity.md");

/// Lo que el modelo necesita saber de dónde corre.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Environment {
    pub project_dir: String,
    /// "windows", "macos", "linux".
    pub os: &'static str,
}

impl Environment {
    pub fn detect(project_dir: impl Into<String>) -> Self {
        Self { project_dir: project_dir.into(), os: std::env::consts::OS }
    }
}

/// El prompt de sistema. Estable dentro de una conversación (sin hora ni
/// nada que cambie por turno) para que el caché del proveedor sirva.
pub fn system_prompt(environment: &Environment) -> String {
    format!(
        "{}\n\n# Entorno\n\n- Carpeta de trabajo: {}\n- Sistema: {}\n",
        IDENTITY.trim_end(),
        environment.project_dir,
        environment.os
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lleva_identidad_y_entorno_y_no_cambia_entre_llamadas() {
        let environment = Environment { project_dir: "/p".into(), os: "linux" };
        let prompt = system_prompt(&environment);
        assert!(prompt.starts_with("Eres May-O"));
        assert!(prompt.contains("- Carpeta de trabajo: /p"));
        assert_eq!(prompt, system_prompt(&environment));
    }
}
