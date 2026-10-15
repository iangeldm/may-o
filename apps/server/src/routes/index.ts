import { Router } from "express"
import { ChatsController } from "@/controllers/chats.controller"
import { ConnectionsController } from "@/controllers/connections.controller"
import { requireUser } from "@/middlewares/auth.middleware"
import { validate } from "@/middlewares/validate.middleware"
import { ShareParams } from "@/validators/chats.schema"
import { accountRoutes } from "./account.routes"
import { aiRoutes } from "./ai.routes"
import { authRoutes } from "./auth.routes"
import { chatsRoutes } from "./chats.routes"
import { connectionsRoutes } from "./connections.routes"
import { healthRoutes } from "./health.routes"
import { modelsRoutes } from "./models.routes"
import { pluginsRoutes } from "./plugins.routes"
import { profileRoutes } from "./profile.routes"
import { projectsRoutes } from "./projects.routes"
import { skillsRoutes } from "./skills.routes"
import { workSharesRoutes } from "./work-shares.routes"

/*
 * Todas las rutas del API: el backend de la web, el escritorio y la app.
 * Cada archivo de rutas usa su controller (chats.routes → ChatsController).
 * Sigue en el escritorio (local): /api/work.
 */
export const routes = Router()

// Públicas.
routes.use("/health", healthRoutes)
routes.use("/auth", authRoutes)
routes.get(
  "/shared/:shareId",
  validate({ params: ShareParams }),
  ChatsController.shared
)
// La vuelta de un servicio tras iniciar sesión: solo reenvía el código.
routes.get("/mcp/oauth/callback", ConnectionsController.callback)

// Todo lo de abajo exige una sesión de Supabase.
routes.use(requireUser)
routes.use("/profile", profileRoutes)
routes.use("/models", modelsRoutes)
routes.use("/projects", projectsRoutes)
routes.use("/chats", chatsRoutes)
routes.use("/skills", skillsRoutes)
routes.use("/plugins", pluginsRoutes)
routes.use("/work-shares", workSharesRoutes)
routes.use("/", connectionsRoutes)
routes.use("/", accountRoutes)
routes.use("/", aiRoutes)
