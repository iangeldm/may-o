import type { Supabase } from "@/libs/supabase/client"

/*
 * Un model es el único que habla con Supabase. Recibe el cliente de la
 * petición (con el token de la persona, así RLS protege cada fila) y su id.
 * Aun con RLS, cada consulta filtra por `user_id`: dos candados son mejor que
 * uno. No conoce Express ni reglas de negocio: solo lee y escribe filas.
 */
export abstract class BaseModel {
  constructor(
    protected readonly db: Supabase,
    protected readonly userId: string
  ) {}
}
