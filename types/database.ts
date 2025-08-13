export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          stripe_customer_id: string | null
          subscription_tier: 'free' | 'starter' | 'pro' | 'unlimited'
          monthly_tokens_used: number
          monthly_tokens_limit: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          stripe_customer_id?: string | null
          subscription_tier?: 'free' | 'starter' | 'pro' | 'unlimited'
          monthly_tokens_used?: number
          monthly_tokens_limit?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          stripe_customer_id?: string | null
          subscription_tier?: 'free' | 'starter' | 'pro' | 'unlimited'
          monthly_tokens_used?: number
          monthly_tokens_limit?: number
          created_at?: string
          updated_at?: string
        }
      }
      projects: {
        Row: {
          id: string
          user_id: string
          title: string
          subtitle: string | null
          book_type: 'nonfiction_guide' | 'how_to' | 'fiction'
          brief: string
          audience: string
          goals: string
          voice_style: Json
          constraints: Json
          target_chapters: number
          status: 'setup' | 'outlining' | 'drafting' | 'revising' | 'completed'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          subtitle?: string | null
          book_type: 'nonfiction_guide' | 'how_to' | 'fiction'
          brief: string
          audience: string
          goals: string
          voice_style?: Json
          constraints?: Json
          target_chapters?: number
          status?: 'setup' | 'outlining' | 'drafting' | 'revising' | 'completed'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          subtitle?: string | null
          book_type?: 'nonfiction_guide' | 'how_to' | 'fiction'
          brief?: string
          audience?: string
          goals?: string
          voice_style?: Json
          constraints?: Json
          target_chapters?: number
          status?: 'setup' | 'outlining' | 'drafting' | 'revising' | 'completed'
          created_at?: string
          updated_at?: string
        }
      }
      ledgers: {
        Row: {
          project_id: string
          data: Json
          token_count: number
          updated_at: string
        }
        Insert: {
          project_id: string
          data?: Json
          token_count?: number
          updated_at?: string
        }
        Update: {
          project_id?: string
          data?: Json
          token_count?: number
          updated_at?: string
        }
      }
      outlines: {
        Row: {
          id: string
          project_id: string
          chapter_index: number
          title: string
          bullets: Json
          locked: boolean
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          chapter_index: number
          title: string
          bullets?: Json
          locked?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          chapter_index?: number
          title?: string
          bullets?: Json
          locked?: boolean
          created_at?: string
        }
      }
      chapters: {
        Row: {
          id: string
          project_id: string
          chapter_index: number
          title: string
          content: string | null
          status: 'pending' | 'generating' | 'draft' | 'edited' | 'recapped' | 'final'
          tokens_used: number
          generation_params: Json
          recap: string | null
          continuity_notes: Json
          version: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          chapter_index: number
          title: string
          content?: string | null
          status?: 'pending' | 'generating' | 'draft' | 'edited' | 'recapped' | 'final'
          tokens_used?: number
          generation_params?: Json
          recap?: string | null
          continuity_notes?: Json
          version?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          chapter_index?: number
          title?: string
          content?: string | null
          status?: 'pending' | 'generating' | 'draft' | 'edited' | 'recapped' | 'final'
          tokens_used?: number
          generation_params?: Json
          recap?: string | null
          continuity_notes?: Json
          version?: number
          created_at?: string
          updated_at?: string
        }
      }
      sources: {
        Row: {
          id: string
          project_id: string
          type: 'note' | 'link' | 'file'
          content: string
          summary: string | null
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          type: 'note' | 'link' | 'file'
          content: string
          summary?: string | null
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          type?: 'note' | 'link' | 'file'
          content?: string
          summary?: string | null
          metadata?: Json
          created_at?: string
        }
      }
      ai_events: {
        Row: {
          id: string
          project_id: string | null
          user_id: string | null
          event_type: 'outline_generate' | 'chapter_generate' | 'chapter_rewrite' | 'recap_generate' | 'export'
          tokens_used: number
          model: string
          cost_cents: number | null
          payload: Json
          error: string | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id?: string | null
          user_id?: string | null
          event_type: 'outline_generate' | 'chapter_generate' | 'chapter_rewrite' | 'recap_generate' | 'export'
          tokens_used: number
          model: string
          cost_cents?: number | null
          payload?: Json
          error?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string | null
          user_id?: string | null
          event_type?: 'outline_generate' | 'chapter_generate' | 'chapter_rewrite' | 'recap_generate' | 'export'
          tokens_used?: number
          model?: string
          cost_cents?: number | null
          payload?: Json
          error?: string | null
          created_at?: string
        }
      }
      exports: {
        Row: {
          id: string
          project_id: string
          format: 'markdown' | 'docx' | 'epub'
          file_path: string
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          format: 'markdown' | 'docx' | 'epub'
          file_path: string
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          format?: 'markdown' | 'docx' | 'epub'
          file_path?: string
          metadata?: Json
          created_at?: string
        }
      }
      stripe_events: {
        Row: {
          id: string
          processed: boolean
          created_at: string
        }
        Insert: {
          id: string
          processed?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          processed?: boolean
          created_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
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

// Helper types
export type Tables<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']
export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T]

// Ledger data structure
export interface LedgerData {
  book_brief: string
  voice_style: string[]
  must_haves: string[]
  must_nots: string[]
  outline: Array<{ ch: number; title: string }>
  entities: {
    characters: Array<{ id: string; bio: string; goals: string }>
    concepts: Array<{ id: string; definition: string; rules: string }>
  }
  facts: string[]
  glossary: Record<string, string>
  recaps: Record<string, string>
}