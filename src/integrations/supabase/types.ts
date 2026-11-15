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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      collection_colors: {
        Row: {
          collection_id: string
          color_id: string
          id: string
        }
        Insert: {
          collection_id: string
          color_id: string
          id?: string
        }
        Update: {
          collection_id?: string
          color_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_colors_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_colors_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "store_colors"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_sizes: {
        Row: {
          collection_id: string
          id: string
          size_id: string
        }
        Insert: {
          collection_id: string
          id?: string
          size_id: string
        }
        Update: {
          collection_id?: string
          id?: string
          size_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_sizes_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_sizes_size_id_fkey"
            columns: ["size_id"]
            isOneToOne: false
            referencedRelation: "store_sizes"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_visible: boolean | null
          name: string
          slug: string
          sort_order: number | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean | null
          name: string
          slug: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean | null
          name?: string
          slug?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      credit_balances: {
        Row: {
          balance: number
          lifetime_purchased: number
          lifetime_spent: number
          updated_at: string
          user_id: string
        }
        Insert: {
          balance?: number
          lifetime_purchased?: number
          lifetime_spent?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          lifetime_purchased?: number
          lifetime_spent?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          created_at: string
          delta: number
          id: string
          metadata: Json | null
          reason: string
          user_id: string
        }
        Insert: {
          created_at?: string
          delta: number
          id?: string
          metadata?: Json | null
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          metadata?: Json | null
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_packs: {
        Row: {
          badge: string | null
          created_at: string
          credits: number
          currency: string
          description: string | null
          id: string
          is_visible: boolean | null
          name: string
          price_cents: number
          slug: string
          sort_order: number | null
          stripe_price_id: string | null
        }
        Insert: {
          badge?: string | null
          created_at?: string
          credits: number
          currency?: string
          description?: string | null
          id?: string
          is_visible?: boolean | null
          name: string
          price_cents: number
          slug: string
          sort_order?: number | null
          stripe_price_id?: string | null
        }
        Update: {
          badge?: string | null
          created_at?: string
          credits?: number
          currency?: string
          description?: string | null
          id?: string
          is_visible?: boolean | null
          name?: string
          price_cents?: number
          slug?: string
          sort_order?: number | null
          stripe_price_id?: string | null
        }
        Relationships: []
      }
      credit_plans: {
        Row: {
          badge: string | null
          created_at: string
          currency: string
          description: string | null
          features: Json | null
          id: string
          is_visible: boolean | null
          monthly_credits: number
          name: string
          price_cents: number
          slug: string
          sort_order: number | null
          stripe_price_id: string | null
        }
        Insert: {
          badge?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json | null
          id?: string
          is_visible?: boolean | null
          monthly_credits: number
          name: string
          price_cents: number
          slug: string
          sort_order?: number | null
          stripe_price_id?: string | null
        }
        Update: {
          badge?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          features?: Json | null
          id?: string
          is_visible?: boolean | null
          monthly_credits?: number
          name?: string
          price_cents?: number
          slug?: string
          sort_order?: number | null
          stripe_price_id?: string | null
        }
        Relationships: []
      }
      generations: {
        Row: {
          created_at: string
          credits_cost: number
          duration_ms: number | null
          error: string | null
          guest_hash: string | null
          id: string
          image_url: string | null
          model: string
          original_image_url: string | null
          original_storage_path: string | null
          prompt: string | null
          reference_count: number
          reference_image_urls: string[] | null
          reference_storage_paths: string[] | null
          storage_path: string | null
          style: string | null
          success: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          credits_cost?: number
          duration_ms?: number | null
          error?: string | null
          guest_hash?: string | null
          id?: string
          image_url?: string | null
          model: string
          original_image_url?: string | null
          original_storage_path?: string | null
          prompt?: string | null
          reference_count?: number
          reference_image_urls?: string[] | null
          reference_storage_paths?: string[] | null
          storage_path?: string | null
          style?: string | null
          success?: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          credits_cost?: number
          duration_ms?: number | null
          error?: string | null
          guest_hash?: string | null
          id?: string
          image_url?: string | null
          model?: string
          original_image_url?: string | null
          original_storage_path?: string | null
          prompt?: string | null
          reference_count?: number
          reference_image_urls?: string[] | null
          reference_storage_paths?: string[] | null
          storage_path?: string | null
          style?: string | null
          success?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      guest_usage: {
        Row: {
          bg_removals_used: number
          first_seen_at: string
          generations_used: number
          id: string
          identifier_hash: string
          last_seen_at: string
        }
        Insert: {
          bg_removals_used?: number
          first_seen_at?: string
          generations_used?: number
          id?: string
          identifier_hash: string
          last_seen_at?: string
        }
        Update: {
          bg_removals_used?: number
          first_seen_at?: string
          generations_used?: number
          id?: string
          identifier_hash?: string
          last_seen_at?: string
        }
        Relationships: []
      }
      hero_showcase: {
        Row: {
          created_at: string
          generation_id: string
          id: string
          ref_crop: Json | null
          slot: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          generation_id: string
          id?: string
          ref_crop?: Json | null
          slot: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          generation_id?: string
          id?: string
          ref_crop?: Json | null
          slot?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hero_showcase_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      home_animation_slots: {
        Row: {
          created_at: string
          generation_id: string
          ref_crop: Json | null
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          generation_id: string
          ref_crop?: Json | null
          role: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          generation_id?: string
          ref_crop?: Json | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_animation_slots_generation_id_fkey"
            columns: ["generation_id"]
            isOneToOne: false
            referencedRelation: "generations"
            referencedColumns: ["id"]
          },
        ]
      }
      model_assets: {
        Row: {
          created_at: string
          description: string | null
          file_url: string
          id: string
          name: string
          printful_data: Json | null
          printful_product_id: number | null
          printful_synced_at: string | null
          settings: Json
          slug: string
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          file_url: string
          id?: string
          name: string
          printful_data?: Json | null
          printful_product_id?: number | null
          printful_synced_at?: string | null
          settings?: Json
          slug: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          file_url?: string
          id?: string
          name?: string
          printful_data?: Json | null
          printful_product_id?: number | null
          printful_synced_at?: string | null
          settings?: Json
          slug?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          created_at: string
          customer_email: string | null
          customer_name: string | null
          id: string
          items: Json
          notes: string | null
          printful_order_id: number | null
          printful_status: string | null
          shipping_address: Json | null
          status: string
          total: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          items?: Json
          notes?: string | null
          printful_order_id?: number | null
          printful_status?: string | null
          shipping_address?: Json | null
          status?: string
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          items?: Json
          notes?: string | null
          printful_order_id?: number | null
          printful_status?: string | null
          shipping_address?: Json | null
          status?: string
          total?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      printful_sync_log: {
        Row: {
          created_at: string
          details: Json | null
          id: string
          kind: string
          message: string | null
          ref_id: string | null
          success: boolean
        }
        Insert: {
          created_at?: string
          details?: Json | null
          id?: string
          kind: string
          message?: string | null
          ref_id?: string | null
          success?: boolean
        }
        Update: {
          created_at?: string
          details?: Json | null
          id?: string
          kind?: string
          message?: string | null
          ref_id?: string | null
          success?: boolean
        }
        Relationships: []
      }
      product_printful_map: {
        Row: {
          created_at: string
          currency: string
          id: string
          model_id: string | null
          placement: string
          printful_product_id: number
          product_id: string
          updated_at: string
          variants: Json
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          model_id?: string | null
          placement?: string
          printful_product_id: number
          product_id: string
          updated_at?: string
          variants?: Json
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          model_id?: string | null
          placement?: string
          printful_product_id?: number
          product_id?: string
          updated_at?: string
          variants?: Json
        }
        Relationships: [
          {
            foreignKeyName: "product_printful_map_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "model_assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_printful_map_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          badge: string | null
          collection: string | null
          colors: string[] | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_visible: boolean | null
          name: string
          price: number
          sizes: string[] | null
          slug: string
          sort_order: number | null
          stock_quantity: number | null
          stock_status: string | null
          updated_at: string
        }
        Insert: {
          badge?: string | null
          collection?: string | null
          colors?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean | null
          name: string
          price?: number
          sizes?: string[] | null
          slug: string
          sort_order?: number | null
          stock_quantity?: number | null
          stock_status?: string | null
          updated_at?: string
        }
        Update: {
          badge?: string | null
          collection?: string | null
          colors?: string[] | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_visible?: boolean | null
          name?: string
          price?: number
          sizes?: string[] | null
          slug?: string
          sort_order?: number | null
          stock_quantity?: number | null
          stock_status?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      site_content: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      store_colors: {
        Row: {
          hex: string
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          hex?: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          hex?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      store_sizes: {
        Row: {
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          id: string
          plan_id: string
          status: string
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_id: string
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          id?: string
          plan_id?: string
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "credit_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_adjust_credits: {
        Args: { _delta: number; _reason: string; _user_id: string }
        Returns: undefined
      }
      admin_list_generations: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          created_at: string
          credits_cost: number
          duration_ms: number
          error: string
          guest_hash: string
          id: string
          image_url: string
          model: string
          original_image_url: string
          original_storage_path: string
          prompt: string
          reference_count: number
          reference_image_urls: string[]
          storage_path: string
          style: string
          success: boolean
          user_email: string
          user_id: string
        }[]
      }
      admin_list_users: {
        Args: never
        Returns: {
          created_at: string
          email: string
          full_name: string
          id: string
          roles: string[]
        }[]
      }
      admin_list_users_full: {
        Args: never
        Returns: {
          balance: number
          created_at: string
          email: string
          full_name: string
          id: string
          lifetime_spent: number
          plan_name: string
          roles: string[]
        }[]
      }
      admin_set_role: {
        Args: {
          _action: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: undefined
      }
      consume_credits: {
        Args: {
          _amount: number
          _metadata?: Json
          _reason: string
          _user_id: string
        }
        Returns: boolean
      }
      get_hero_showcase: {
        Args: never
        Returns: {
          created_at: string
          generation_id: string
          image_url: string
          model: string
          original_image_url: string
          prompt: string
          ref_crop: Json
          reference_count: number
          reference_image_urls: string[]
          slot: number
          style: string
        }[]
      }
      get_home_animation: {
        Args: never
        Returns: {
          created_at: string
          generation_id: string
          image_url: string
          model: string
          original_image_url: string
          prompt: string
          ref_crop: Json
          reference_count: number
          reference_image_urls: string[]
          role: string
          style: string
        }[]
      }
      grant_credits: {
        Args: {
          _amount: number
          _metadata?: Json
          _reason: string
          _user_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
