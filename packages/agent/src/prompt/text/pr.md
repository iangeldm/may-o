Abre un pull request en GitHub con lo que hay en esta rama:

1. Mira dónde estás: `github` con `status` (repo, rama principal, rama actual y si ya tiene PR) y `git status` / `git log <principal>..HEAD --oneline` / `git diff <principal>...HEAD --stat`.
2. Si estás en la rama principal, crea una rama con un nombre corto que diga el cambio. Si hay cambios sin commit que van en el PR, haz commit con un mensaje claro (Conventional Commits si el repo los usa); si no es obvio qué va, pregunta antes.
3. Escribe el título (corto, en el idioma del repo) y una descripción en Markdown: qué cambia y por qué, cómo se probó y lo que quede pendiente. Si arregla un issue, «Closes #N».
4. Ábrelo con `github_publish` (`pr_create`) y responde con el enlace.

Si la rama ya tiene un PR abierto, no abras otro: di cuál es.
