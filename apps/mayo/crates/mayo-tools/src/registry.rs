use std::sync::Arc;

use mayo_protocol::ToolSpec;

use crate::Tool;

/// Las herramientas disponibles, en el orden en que se registraron (el
/// orden es estable para que el caché de prompt del proveedor sirva).
#[derive(Debug, Clone, Default)]
pub struct Registry {
    tools: Vec<Arc<dyn Tool>>,
}

impl Registry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Archivos y consola: lo que `mayo` trae de serie.
    pub fn builtin() -> Self {
        let mut registry = Self::new();
        crate::fs::register(&mut registry);
        crate::shell::register(&mut registry);
        registry
    }

    /// Añade una herramienta; si ya había una con ese nombre, la reemplaza.
    pub fn register(&mut self, tool: impl Tool + 'static) {
        self.register_shared(Arc::new(tool));
    }

    pub fn register_shared(&mut self, tool: Arc<dyn Tool>) {
        match self.tools.iter_mut().find(|known| known.name() == tool.name()) {
            Some(slot) => *slot = tool,
            None => self.tools.push(tool),
        }
    }

    pub fn get(&self, name: &str) -> Option<&Arc<dyn Tool>> {
        self.tools.iter().find(|tool| tool.name() == name)
    }

    pub fn names(&self) -> Vec<&'static str> {
        self.tools.iter().map(|tool| tool.name()).collect()
    }

    /// Lo que ve el modelo, sin las que `hidden` esconde.
    pub fn specs(&self, hidden: impl Fn(&str) -> bool) -> Vec<ToolSpec> {
        self.tools.iter().filter(|tool| !hidden(tool.name())).map(|tool| tool.spec()).collect()
    }

    pub fn len(&self) -> usize {
        self.tools.len()
    }

    pub fn is_empty(&self) -> bool {
        self.tools.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn las_de_serie_tienen_esquemas_coherentes() {
        let registry = Registry::builtin();
        let names = registry.names();
        for expected in [
            "fs_read",
            "fs_write",
            "fs_edit",
            "fs_delete",
            "fs_list",
            "fs_find",
            "fs_grep",
            "fs_info",
            "sh_run",
            "sh_start",
            "sh_output",
            "sh_kill",
        ] {
            assert!(names.contains(&expected), "falta {expected}");
        }
        for spec in registry.specs(|_| false) {
            let schema = &spec.input_schema;
            assert_eq!(schema["type"], "object", "{}", spec.name);
            assert_eq!(schema["additionalProperties"], false, "{}", spec.name);
            let properties = schema["properties"].as_object().expect("properties");
            for required in schema["required"].as_array().expect("required") {
                let key = required.as_str().expect("texto");
                assert!(properties.contains_key(key), "{}: {key} sin describir", spec.name);
            }
            for (key, property) in properties {
                assert!(
                    property["description"].as_str().is_some_and(|text| !text.is_empty()),
                    "{}.{key} sin descripción",
                    spec.name
                );
            }
            assert!(spec.description.len() > 20, "{}", spec.name);
        }
    }

    #[test]
    fn registrar_dos_veces_reemplaza_y_se_pueden_esconder() {
        let mut registry = Registry::builtin();
        let before = registry.len();
        registry.register(crate::fs::ReadFile);
        assert_eq!(registry.len(), before);
        assert!(registry.get("fs_read").is_some());
        assert!(registry.get("no_existe").is_none());
        let visible = registry.specs(|name| name.starts_with("sh_"));
        assert!(visible.iter().all(|spec| !spec.name.starts_with("sh_")));
        assert_eq!(visible.len(), before - 4);
    }
}
