import { Router } from "express"
import { requireUser } from "@/middlewares/auth.middleware"
import { aiRoutes } from "./ai.routes"
import { healthRoutes } from "./health.routes"
import { modelsRoutes } from "./models.routes"
import { profileRoutes } from "./profile.routes"
import { projectsRoutes } from "./projects.routes"

/*
 * Todas las rutas del API. Son las mismas que sirve hoy la web en `app/api`
 * (mismo método, ruta y respuesta): los clientes solo cambian la URL base.
 * Siguen en la web: /api/app/:action, /api/mcp/oauth/* y /api/work (local).
 */
export const routes = Router()

// Públicas.
routes.use("/health", healthRoutes)

// Todo lo de abajo exige una sesión de Supabase.
routes.use(requireUser)
routes.use("/profile", profileRoutes)
routes.use("/models", modelsRoutes)
routes.use("/projects", projectsRoutes)
routes.use("/", aiRoutes)
