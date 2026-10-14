import { Router } from "express"
import { ConnectionsController } from "@/controllers/connections.controller"
import { validate } from "@/middlewares/validate.middleware"
import { IdParams } from "@/validators/common.schema"
import {
  ApprovalBody,
  CallToolBody,
  CatalogParams,
  ConnectionBody,
  EnabledBody,
  OAuthFinishBody,
  ToolBody,
  ToolParams
} from "@/validators/extensions.schema"

/** Conectores MCP, su inicio de sesión y los permisos de herramientas. */
export const connectionsRoutes = Router()

const byId = validate({ params: IdParams })

connectionsRoutes.get("/connectors", ConnectionsController.connectors)
connectionsRoutes.get("/connections", ConnectionsController.list)
connectionsRoutes.get("/connections/tools", ConnectionsController.tools)
connectionsRoutes.post(
  "/connections",
  validate({ body: ConnectionBody }),
  ConnectionsController.save
)
connectionsRoutes.post(
  "/connections/catalog/:catalogId",
  validate({ params: CatalogParams }),
  ConnectionsController.connectCatalog
)
connectionsRoutes.post(
  "/connections/:id/reconnect",
  byId,
  ConnectionsController.reconnect
)
connectionsRoutes.post(
  "/connections/:id/test",
  byId,
  ConnectionsController.test
)
connectionsRoutes.patch(
  "/connections/:id/enabled",
  validate({ params: IdParams, body: EnabledBody }),
  ConnectionsController.toggle
)
connectionsRoutes.patch(
  "/connections/:id/approval",
  validate({ params: IdParams, body: ApprovalBody }),
  ConnectionsController.approval
)
connectionsRoutes.delete("/connections/:id", byId, ConnectionsController.delete)
connectionsRoutes.post(
  "/connections/:id/call",
  validate({ params: IdParams, body: CallToolBody }),
  ConnectionsController.call
)

connectionsRoutes.get("/tool-permissions", ConnectionsController.permissions)
connectionsRoutes.post(
  "/tool-permissions",
  validate({ body: ToolBody }),
  ConnectionsController.allowTool
)
connectionsRoutes.delete(
  "/tool-permissions/:tool",
  validate({ params: ToolParams }),
  ConnectionsController.revokeTool
)

connectionsRoutes.post(
  "/mcp/oauth/finish",
  validate({ body: OAuthFinishBody }),
  ConnectionsController.finishOAuth
)
