// Generado desde Supabase (MCP generate_typescript_types). No editar a mano:
// si cambias la base de datos, vuelve a generarlo.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      chats: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          chat_id: string
          created_at: string
          id: string
          metadata: Json | null
          parts: Json
          role: string
          user_id: string
        }
        Insert: {
          chat_id: string
          created_at?: string
          id: string
          metadata?: Json | null
          parts?: Json
          role: string
          user_id?: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          parts?: Json
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          }
        ]
      }
      profiles: {
        Row: {
          created_at: string
          default_effort: string
          default_model: string
          about: string
          full_name: string
          id: string
          nickname: string
          occupation: string
          show_paid_models: boolean
          system_prompt: string
          updated_at: string
          username: string | null
        }
        Insert: {
          created_at?: string
          default_effort?: string
          default_model?: string
          about?: string
          full_name?: string
          id: string
          nickname?: string
          occupation?: string
          show_paid_models?: boolean
          system_prompt?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          default_effort?: string
          default_model?: string
          about?: string
          full_name?: string
          id?: string
          nickname?: string
          occupation?: string
          show_paid_models?: boolean
          system_prompt?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      provider_keys: {
        Row: {
          api_key: string
          base_url: string | null
          created_at: string
          provider: string
          updated_at: string
          user_id: string
        }
        Insert: {
          api_key?: string
          base_url?: string | null
          created_at?: string
          provider: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          api_key?: string
          base_url?: string | null
          created_at?: string
          provider?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      usage_events: {
        Row: {
          cost: number | null
          created_at: string
          id: number
          input_tokens: number
          model: string
          output_tokens: number
          reasoning_tokens: number
          user_id: string
        }
        Insert: {
          cost?: number | null
          created_at?: string
          id?: never
          input_tokens?: number
          model: string
          output_tokens?: number
          reasoning_tokens?: number
          user_id?: string
        }
        Update: {
          cost?: number | null
          created_at?: string
          id?: never
          input_tokens?: number
          model?: string
          output_tokens?: number
          reasoning_tokens?: number
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      usage_by_model: {
        Row: {
          answers: number | null
          cost: number | null
          input_tokens: number | null
          last_used_at: string | null
          model: string | null
          output_tokens: number | null
          reasoning_tokens: number | null
          user_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
