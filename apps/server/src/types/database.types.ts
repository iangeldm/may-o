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
          archived_at: string | null
          created_at: string
          id: string
          permission_mode: string
          pinned_at: string | null
          share_id: string | null
          project_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          id: string
          permission_mode?: string
          pinned_at?: string | null
          share_id?: string | null
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          permission_mode?: string
          pinned_at?: string | null
          share_id?: string | null
          project_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chats_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          }
        ]
      }
      mcp_connections: {
        Row: {
          approval: string
          auth_type: string
          catalog_id: string | null
          checked_at: string | null
          created_at: string
          enabled: boolean
          header_name: string | null
          id: string
          last_error: string | null
          name: string
          plugin_id: string | null
          secret: string
          tools: Json
          updated_at: string
          url: string
          user_id: string
        }
        Insert: {
          approval?: string
          auth_type?: string
          catalog_id?: string | null
          checked_at?: string | null
          created_at?: string
          enabled?: boolean
          header_name?: string | null
          id?: string
          last_error?: string | null
          name: string
          plugin_id?: string | null
          secret?: string
          tools?: Json
          updated_at?: string
          url: string
          user_id?: string
        }
        Update: {
          approval?: string
          auth_type?: string
          catalog_id?: string | null
          checked_at?: string | null
          created_at?: string
          enabled?: boolean
          header_name?: string | null
          id?: string
          last_error?: string | null
          name?: string
          plugin_id?: string | null
          secret?: string
          tools?: Json
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_connections_plugin_id_fkey"
            columns: ["plugin_id"]
            isOneToOne: false
            referencedRelation: "plugins"
            referencedColumns: ["id"]
          }
        ]
      }
      mcp_oauth: {
        Row: {
          client_information: Json | null
          code_verifier: string | null
          connection_id: string
          state: string | null
          tokens: Json | null
          updated_at: string
          user_id: string
        }
        Insert: {
          client_information?: Json | null
          code_verifier?: string | null
          connection_id: string
          state?: string | null
          tokens?: Json | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          client_information?: Json | null
          code_verifier?: string | null
          connection_id?: string
          state?: string | null
          tokens?: Json | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_oauth_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "mcp_connections"
            referencedColumns: ["id"]
          }
        ]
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
      plugin_installs: {
        Row: {
          installed_at: string
          plugin_id: string
          user_id: string
          version: string
        }
        Insert: {
          installed_at?: string
          plugin_id: string
          user_id?: string
          version: string
        }
        Update: {
          installed_at?: string
          plugin_id?: string
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "plugin_installs_plugin_id_fkey"
            columns: ["plugin_id"]
            isOneToOne: false
            referencedRelation: "plugins"
            referencedColumns: ["id"]
          }
        ]
      }
      plugins: {
        Row: {
          author_id: string | null
          author_name: string
          category: string
          created_at: string
          description: string
          icon: string
          id: string
          installs: number
          manifest: Json
          name: string
          official: boolean
          published_at: string | null
          review_note: string | null
          slug: string
          status: string
          updated_at: string
          version: string
        }
        Insert: {
          author_id?: string | null
          author_name?: string
          category: string
          created_at?: string
          description: string
          icon?: string
          id?: string
          installs?: number
          manifest: Json
          name: string
          official?: boolean
          published_at?: string | null
          review_note?: string | null
          slug: string
          status?: string
          updated_at?: string
          version: string
        }
        Update: {
          author_id?: string | null
          author_name?: string
          category?: string
          created_at?: string
          description?: string
          icon?: string
          id?: string
          installs?: number
          manifest?: Json
          name?: string
          official?: boolean
          published_at?: string | null
          review_note?: string | null
          slug?: string
          status?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          default_effort: string
          default_model: string
          about: string
          full_name: string
          hidden_models: string[]
          hide_models_in_battle: boolean
          id: string
          memory: string
          memory_enabled: boolean
          memory_updated_at: string | null
          nickname: string
          occupation: string
          role: string
          show_paid_models: boolean
          system_prompt: string
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
          username: string | null
        }
        Insert: {
          created_at?: string
          default_effort?: string
          default_model?: string
          about?: string
          full_name?: string
          hidden_models?: string[]
          hide_models_in_battle?: boolean
          id: string
          memory?: string
          memory_enabled?: boolean
          memory_updated_at?: string | null
          nickname?: string
          occupation?: string
          role?: string
          show_paid_models?: boolean
          system_prompt?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          created_at?: string
          default_effort?: string
          default_model?: string
          about?: string
          full_name?: string
          hidden_models?: string[]
          hide_models_in_battle?: boolean
          id?: string
          memory?: string
          memory_enabled?: boolean
          memory_updated_at?: string | null
          nickname?: string
          occupation?: string
          role?: string
          show_paid_models?: boolean
          system_prompt?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      project_chunks: {
        Row: {
          content: string
          embedding: string | null
          embedding_model: string | null
          file_id: string
          fts: unknown
          id: number
          position: number
          project_id: string
          user_id: string
        }
        Insert: {
          content: string
          embedding?: string | null
          embedding_model?: string | null
          file_id: string
          fts?: unknown
          id?: never
          position: number
          project_id: string
          user_id?: string
        }
        Update: {
          content?: string
          embedding?: string | null
          embedding_model?: string | null
          file_id?: string
          fts?: unknown
          id?: never
          position?: number
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_chunks_file_id_fkey"
            columns: ["file_id"]
            isOneToOne: false
            referencedRelation: "project_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_chunks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          }
        ]
      }
      project_files: {
        Row: {
          chunk_count: number
          created_at: string
          error: string | null
          id: string
          mime: string
          name: string
          project_id: string
          size: number
          status: string
          storage_path: string
          user_id: string
        }
        Insert: {
          chunk_count?: number
          created_at?: string
          error?: string | null
          id?: string
          mime: string
          name: string
          project_id: string
          size: number
          status?: string
          storage_path: string
          user_id?: string
        }
        Update: {
          chunk_count?: number
          created_at?: string
          error?: string | null
          id?: string
          mime?: string
          name?: string
          project_id?: string
          size?: number
          status?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_files_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          }
        ]
      }
      project_skills: {
        Row: {
          project_id: string
          skill_id: string
          user_id: string
        }
        Insert: {
          project_id: string
          skill_id: string
          user_id?: string
        }
        Update: {
          project_id?: string
          skill_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_skills_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_skills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          }
        ]
      }
      projects: {
        Row: {
          created_at: string
          description: string
          id: string
          instructions: string
          memory: string
          memory_updated_at: string | null
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string
          id?: string
          instructions?: string
          memory?: string
          memory_updated_at?: string | null
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          instructions?: string
          memory?: string
          memory_updated_at?: string | null
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      provider_keys: {
        Row: {
          api_key: string
          base_url: string | null
          created_at: string
          key_hint: string
          provider: string
          secret_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          api_key?: string
          base_url?: string | null
          created_at?: string
          key_hint?: string
          provider: string
          secret_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          api_key?: string
          base_url?: string | null
          created_at?: string
          key_hint?: string
          provider?: string
          secret_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      skills: {
        Row: {
          command: string | null
          created_at: string
          description: string
          enabled: boolean
          files: Json
          hub: Json | null
          id: string
          instructions: string
          name: string
          plugin_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          command?: string | null
          created_at?: string
          description?: string
          enabled?: boolean
          files?: Json
          hub?: Json | null
          id?: string
          instructions: string
          name: string
          plugin_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          command?: string | null
          created_at?: string
          description?: string
          enabled?: boolean
          files?: Json
          hub?: Json | null
          id?: string
          instructions?: string
          name?: string
          plugin_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skills_plugin_id_fkey"
            columns: ["plugin_id"]
            isOneToOne: false
            referencedRelation: "plugins"
            referencedColumns: ["id"]
          }
        ]
      }
      spend_limits: {
        Row: {
          amount: number
          scope: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          scope: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          amount?: number
          scope?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tool_permissions: {
        Row: {
          created_at: string
          tool: string
          user_id: string
        }
        Insert: {
          created_at?: string
          tool: string
          user_id?: string
        }
        Update: {
          created_at?: string
          tool?: string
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
          source: string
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
          source?: string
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
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      voice_routines: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          name: string
          phrases: string[]
          steps: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          name: string
          phrases: string[]
          steps: Json
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          name?: string
          phrases?: string[]
          steps?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_shares: {
        Row: {
          created_at: string
          id: string
          messages: Json
          thread_id: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          messages: Json
          thread_id: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          messages?: Json
          thread_id?: string
          title?: string
          updated_at?: string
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
      usage_by_source: {
        Row: {
          answers: number | null
          cost: number | null
          input_tokens: number | null
          last_used_at: string | null
          output_tokens: number | null
          reasoning_tokens: number | null
          source: string | null
          user_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      get_shared_chat: { Args: { p_share_id: string }; Returns: Json }
      get_shared_work: { Args: { p_share_id: string }; Returns: Json }
      create_cli_login: {
        Args: { p_device_hash: string; p_label: string; p_user_code: string }
        Returns: undefined
      }
      peek_cli_login: {
        Args: { p_user_code: string }
        Returns: { created_at: string; label: string }[]
      }
      approve_cli_login: {
        Args: { p_session: string; p_user_code: string }
        Returns: boolean
      }
      deny_cli_login: { Args: { p_user_code: string }; Returns: boolean }
      take_cli_login: {
        Args: { p_device_hash: string }
        Returns: { session: string | null; status: string }[]
      }
      provider_key_secrets: {
        Args: never
        Returns: {
          api_key: string
          base_url: string | null
          provider: string
        }[]
      }
      save_provider_key: {
        Args: {
          p_api_key: string
          p_base_url: string | null
          p_provider: string
        }
        Returns: undefined
      }
      is_admin: { Args: never; Returns: boolean }
      match_project_chunks: {
        Args: {
          p_count?: number
          p_embedding?: string
          p_embedding_model?: string
          p_project_id: string
          p_query: string
        }
        Returns: {
          content: string
          file_id: string
          file_name: string
          id: number
          position: number
          score: number
        }[]
      }
      search_chats: {
        Args: { p_count?: number; p_query: string }
        Returns: {
          archived: boolean
          id: string
          project_id: string
          project_name: string
          snippet: string
          title: string
          updated_at: string
        }[]
      }
      spend_by_model: {
        Args: { p_since: string }
        Returns: { cost: number; model: string }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
