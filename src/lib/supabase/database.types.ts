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
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string
          id: string
          is_default: boolean
          name: string
          parent_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          parent_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          parent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_user_id_fkey"
            columns: ["parent_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      goals: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          item_id: string | null
          limit_paise: number
          period: Database["public"]["Enums"]["goal_period"]
          user_id: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          limit_paise: number
          period?: Database["public"]["Enums"]["goal_period"]
          user_id: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          limit_paise?: number
          period?: Database["public"]["Enums"]["goal_period"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "goals_item_id_user_id_fkey"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      import_batches: {
        Row: {
          bank: string
          created_at: string
          file_name: string
          id: string
          matched_count: number
          row_count: number
          user_id: string
        }
        Insert: {
          bank: string
          created_at?: string
          file_name: string
          id?: string
          matched_count?: number
          row_count?: number
          user_id: string
        }
        Update: {
          bank?: string
          created_at?: string
          file_name?: string
          id?: string
          matched_count?: number
          row_count?: number
          user_id?: string
        }
        Relationships: []
      }
      item_lines: {
        Row: {
          amount_paise: number
          created_at: string
          id: string
          item_id: string | null
          label: string | null
          quantity: number
          transaction_id: string
          unit_price_paise: number | null
          user_id: string
        }
        Insert: {
          amount_paise: number
          created_at?: string
          id?: string
          item_id?: string | null
          label?: string | null
          quantity?: number
          transaction_id: string
          unit_price_paise?: number | null
          user_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          id?: string
          item_id?: string | null
          label?: string | null
          quantity?: number
          transaction_id?: string
          unit_price_paise?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_lines_item_id_user_id_fkey"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "item_lines_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "spend_lines"
            referencedColumns: ["transaction_id", "user_id"]
          },
          {
            foreignKeyName: "item_lines_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      items: {
        Row: {
          archived_at: string | null
          category_id: string | null
          created_at: string
          id: string
          is_sample: boolean
          is_usual: boolean
          merged_into_id: string | null
          name: string
          unit: string | null
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          id?: string
          is_sample?: boolean
          is_usual?: boolean
          merged_into_id?: string | null
          name: string
          unit?: string | null
          user_id: string
        }
        Update: {
          archived_at?: string | null
          category_id?: string | null
          created_at?: string
          id?: string
          is_sample?: boolean
          is_usual?: boolean
          merged_into_id?: string | null
          name?: string
          unit?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_category_id_user_id_fkey"
            columns: ["category_id", "user_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "items_merged_into_id_user_id_fkey"
            columns: ["merged_into_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          locale: string
          onboarded_at: string | null
          upi_apps: Database["public"]["Enums"]["upi_app"][]
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          locale?: string
          onboarded_at?: string | null
          upi_apps?: Database["public"]["Enums"]["upi_app"][]
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          locale?: string
          onboarded_at?: string | null
          upi_apps?: Database["public"]["Enums"]["upi_app"][]
        }
        Relationships: []
      }
      shop_memory: {
        Row: {
          item_id: string
          last_amount_paise: number | null
          last_upi_app: Database["public"]["Enums"]["upi_app"] | null
          shop_id: string
          times_seen: number
          updated_at: string
          user_id: string
        }
        Insert: {
          item_id: string
          last_amount_paise?: number | null
          last_upi_app?: Database["public"]["Enums"]["upi_app"] | null
          shop_id: string
          times_seen?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          item_id?: string
          last_amount_paise?: number | null
          last_upi_app?: Database["public"]["Enums"]["upi_app"] | null
          shop_id?: string
          times_seen?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_memory_item_id_user_id_fkey"
            columns: ["item_id", "user_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "shop_memory_shop_id_user_id_fkey"
            columns: ["shop_id", "user_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      shops: {
        Row: {
          aliases: string[]
          created_at: string
          display_name: string
          id: string
          is_sample: boolean
          upi_handle: string | null
          user_id: string
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          display_name: string
          id?: string
          is_sample?: boolean
          upi_handle?: string | null
          user_id: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          display_name?: string
          id?: string
          is_sample?: boolean
          upi_handle?: string | null
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount_paise: number
          created_at: string
          direction: Database["public"]["Enums"]["txn_direction"]
          id: string
          import_batch_id: string | null
          is_sample: boolean
          is_transfer: boolean
          note: string | null
          occurred_at: string
          screenshot_path: string | null
          shop_id: string | null
          source: Database["public"]["Enums"]["txn_source"]
          source_ref: string | null
          status: Database["public"]["Enums"]["txn_status"]
          upi_app: Database["public"]["Enums"]["upi_app"] | null
          user_id: string
        }
        Insert: {
          amount_paise: number
          created_at?: string
          direction?: Database["public"]["Enums"]["txn_direction"]
          id?: string
          import_batch_id?: string | null
          is_sample?: boolean
          is_transfer?: boolean
          note?: string | null
          occurred_at: string
          screenshot_path?: string | null
          shop_id?: string | null
          source?: Database["public"]["Enums"]["txn_source"]
          source_ref?: string | null
          status?: Database["public"]["Enums"]["txn_status"]
          upi_app?: Database["public"]["Enums"]["upi_app"] | null
          user_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          direction?: Database["public"]["Enums"]["txn_direction"]
          id?: string
          import_batch_id?: string | null
          is_sample?: boolean
          is_transfer?: boolean
          note?: string | null
          occurred_at?: string
          screenshot_path?: string | null
          shop_id?: string | null
          source?: Database["public"]["Enums"]["txn_source"]
          source_ref?: string | null
          status?: Database["public"]["Enums"]["txn_status"]
          upi_app?: Database["public"]["Enums"]["upi_app"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_import_batch_id_user_id_fkey"
            columns: ["import_batch_id", "user_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "transactions_shop_id_user_id_fkey"
            columns: ["shop_id", "user_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Views: {
      spend_lines: {
        Row: {
          amount_paise: number | null
          category_id: string | null
          is_sample: boolean | null
          item_id: string | null
          line_id: string | null
          occurred_at: string | null
          quantity: number | null
          shop_id: string | null
          status: Database["public"]["Enums"]["txn_status"] | null
          transaction_id: string | null
          upi_app: Database["public"]["Enums"]["upi_app"] | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_shop_id_user_id_fkey"
            columns: ["shop_id", "user_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Functions: {
      _check_lines: {
        Args: { p_amount_paise: number; p_lines: Json }
        Returns: undefined
      }
      _rebuild_shop_memory: {
        Args: { p_shops: string[]; p_user: string }
        Returns: undefined
      }
      _resolve_item: {
        Args: {
          p_category?: string
          p_item_id: string
          p_name: string
          p_sample?: boolean
          p_user: string
        }
        Returns: string
      }
      _resolve_shop: {
        Args: { p_name: string; p_sample?: boolean; p_user: string }
        Returns: string
      }
      _sample_payment: {
        Args: {
          p_app: Database["public"]["Enums"]["upi_app"]
          p_at: string
          p_lines: Json
          p_shop: string
          p_source?: Database["public"]["Enums"]["txn_source"]
          p_total?: number
          p_transfer?: boolean
          p_user: string
        }
        Returns: undefined
      }
      load_sample_data: { Args: never; Returns: number }
      remove_sample_data: { Args: never; Returns: number }
      save_manual_payment: {
        Args: {
          p_amount_paise: number
          p_lines: Json
          p_note: string
          p_occurred_at?: string
          p_shop_name: string
          p_upi_app: Database["public"]["Enums"]["upi_app"]
        }
        Returns: string
      }
      set_transfer: {
        Args: { p_id: string; p_is_transfer: boolean }
        Returns: undefined
      }
      update_payment: {
        Args: {
          p_amount_paise: number
          p_id: string
          p_lines: Json
          p_note: string
          p_occurred_at: string
          p_shop_name: string
          p_upi_app: Database["public"]["Enums"]["upi_app"]
        }
        Returns: string
      }
    }
    Enums: {
      goal_period: "weekly" | "monthly"
      txn_direction: "debit" | "credit"
      txn_source:
        | "manual"
        | "screenshot"
        | "statement"
        | "gmail"
        | "notification"
        | "aa"
      txn_status: "tagged" | "untagged"
      upi_app: "gpay" | "phonepe" | "navi" | "bhim" | "paytm" | "other"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      goal_period: ["weekly", "monthly"],
      txn_direction: ["debit", "credit"],
      txn_source: [
        "manual",
        "screenshot",
        "statement",
        "gmail",
        "notification",
        "aa",
      ],
      txn_status: ["tagged", "untagged"],
      upi_app: ["gpay", "phonepe", "navi", "bhim", "paytm", "other"],
    },
  },
} as const
