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
      journal_entries: {
        Row: {
          body: string
          created_at: string
          entry_date: string
          id: string
          minutes: number
          mood: number | null
          plan_task_id: string | null
          reading_list_item_id: string | null
          set_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          entry_date?: string
          id?: string
          minutes?: number
          mood?: number | null
          plan_task_id?: string | null
          reading_list_item_id?: string | null
          set_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          entry_date?: string
          id?: string
          minutes?: number
          mood?: number | null
          plan_task_id?: string | null
          reading_list_item_id?: string | null
          set_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_plan_task_id_fkey"
            columns: ["plan_task_id"]
            isOneToOne: false
            referencedRelation: "study_plan_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_reading_list_item_id_fkey"
            columns: ["reading_list_item_id"]
            isOneToOne: false
            referencedRelation: "reading_list_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      reading_list_items: {
        Row: {
          abstract: string | null
          authors: string[]
          citations: number
          created_at: string
          doi: string | null
          id: string
          key_contribution: string | null
          notes: string | null
          paper_id: string
          read: boolean
          title: string
          topic: string | null
          url: string | null
          user_id: string
          venue: string | null
          year: number | null
        }
        Insert: {
          abstract?: string | null
          authors?: string[]
          citations?: number
          created_at?: string
          doi?: string | null
          id?: string
          key_contribution?: string | null
          notes?: string | null
          paper_id: string
          read?: boolean
          title: string
          topic?: string | null
          url?: string | null
          user_id: string
          venue?: string | null
          year?: number | null
        }
        Update: {
          abstract?: string | null
          authors?: string[]
          citations?: number
          created_at?: string
          doi?: string | null
          id?: string
          key_contribution?: string | null
          notes?: string | null
          paper_id?: string
          read?: boolean
          title?: string
          topic?: string | null
          url?: string | null
          user_id?: string
          venue?: string | null
          year?: number | null
        }
        Relationships: []
      }
      shared_reading_paths: {
        Row: {
          created_at: string
          id: string
          overview: string | null
          payload: Json
          topic: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          overview?: string | null
          payload: Json
          topic: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          overview?: string | null
          payload?: Json
          topic?: string
          user_id?: string | null
        }
        Relationships: []
      }
      study_outputs: {
        Row: {
          content: Json
          created_at: string
          id: string
          kind: string
          set_id: string
          user_id: string
        }
        Insert: {
          content?: Json
          created_at?: string
          id?: string
          kind: string
          set_id: string
          user_id: string
        }
        Update: {
          content?: Json
          created_at?: string
          id?: string
          kind?: string
          set_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_outputs_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      study_plan_tasks: {
        Row: {
          created_at: string
          detail: string | null
          done: boolean
          due_date: string
          id: string
          kind: string
          position: number
          reading_list_item_id: string | null
          set_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          detail?: string | null
          done?: boolean
          due_date: string
          id?: string
          kind?: string
          position?: number
          reading_list_item_id?: string | null
          set_id?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          done?: boolean
          due_date?: string
          id?: string
          kind?: string
          position?: number
          reading_list_item_id?: string | null
          set_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_plan_tasks_reading_list_item_id_fkey"
            columns: ["reading_list_item_id"]
            isOneToOne: false
            referencedRelation: "reading_list_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_plan_tasks_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      study_progress: {
        Row: {
          answers: Json
          created_at: string
          flipped: Json
          id: string
          last_kind: string | null
          scroll_y: number
          set_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          answers?: Json
          created_at?: string
          flipped?: Json
          id?: string
          last_kind?: string | null
          scroll_y?: number
          set_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: Json
          created_at?: string
          flipped?: Json
          id?: string
          last_kind?: string | null
          scroll_y?: number
          set_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_progress_set_id_fkey"
            columns: ["set_id"]
            isOneToOne: false
            referencedRelation: "study_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      study_sets: {
        Row: {
          created_at: string
          exam_date: string | null
          id: string
          instructions: string | null
          is_pack: boolean
          level: string
          outputs: string[]
          status: string
          subject: string
          topics: string[]
          user_id: string
        }
        Insert: {
          created_at?: string
          exam_date?: string | null
          id?: string
          instructions?: string | null
          is_pack?: boolean
          level?: string
          outputs?: string[]
          status?: string
          subject: string
          topics?: string[]
          user_id: string
        }
        Update: {
          created_at?: string
          exam_date?: string | null
          id?: string
          instructions?: string | null
          is_pack?: boolean
          level?: string
          outputs?: string[]
          status?: string
          subject?: string
          topics?: string[]
          user_id?: string
        }
        Relationships: []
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
