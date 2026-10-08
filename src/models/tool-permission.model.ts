import { BaseModel } from "./base.model"

/** Las herramientas que la persona permitió "siempre" (`tool_permissions`). */
export class ToolPermissionModel extends BaseModel {
  /** Por nombre: "remember" o "<conexión>__<herramienta>". */
  async allowed(): Promise<Set<string>> {
    const { data } = await this.db
      .from("tool_permissions")
      .select("tool")
      .eq("user_id", this.userId)
    return new Set((data ?? []).map((row) => row.tool))
  }
}
