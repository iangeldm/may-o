import type { Supabase } from "@/libs/supabase/client"
import type { BaseModel } from "@/models/base.model"
import type { RequestAuth } from "@/types/auth"

/** Cualquier model: se construye con el cliente y el id de quien llama. */
type ModelClass<T extends BaseModel> = new (db: Supabase, userId: string) => T

/*
 * Un service es la lógica de negocio: decide qué se puede hacer y en qué
 * orden, y usa los models para leer y escribir. No conoce `req` ni `res`
 * (así se puede usar igual desde una ruta, una prueba o, más adelante, la
 * TUI). Vive lo que dura una petición: se crea con quien llama.
 */
export abstract class BaseService {
  constructor(protected readonly auth: RequestAuth) {}

  protected get userId(): string {
    return this.auth.user.id
  }

  /** Un model con la sesión de quien llama. */
  protected model<T extends BaseModel>(Model: ModelClass<T>): T {
    return new Model(this.auth.supabase, this.auth.user.id)
  }
}
