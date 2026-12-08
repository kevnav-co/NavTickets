// Tipos de la base de producción (proyecto hvysnxvuyexacktlwsbm), generados con la
// Management API de Supabase (equivale a `npx supabase gen types typescript --project-id hvysnxvuyexacktlwsbm --schema public`).
// No editar a mano: regenerar tras cada migración aplicada en producción.
// Generado el 08/12/2026, con la base en la migración 055.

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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_auth_id: string | null
          actor_name: string | null
          company_id: string | null
          company_name: string | null
          created_at: string
          details: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_auth_id?: string | null
          actor_name?: string | null
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
        }
        Update: {
          action?: string
          actor_auth_id?: string | null
          actor_name?: string | null
          company_id?: string | null
          company_name?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: never
        }
        Relationships: []
      }
      assistant_conversations: {
        Row: {
          channel: string
          client_id: string | null
          company_id: string
          created_at: string
          id: string
          input_tokens: number
          ip_hash: string | null
          last_message_at: string
          model: string | null
          output_tokens: number
          provider: string | null
          status: string
          turn_count: number
          verified_at: string | null
          verified_email: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          client_id?: string | null
          company_id: string
          created_at?: string
          id?: string
          input_tokens?: number
          ip_hash?: string | null
          last_message_at?: string
          model?: string | null
          output_tokens?: number
          provider?: string | null
          status?: string
          turn_count?: number
          verified_at?: string | null
          verified_email?: string | null
        }
        Update: {
          channel?: string
          client_id?: string | null
          company_id?: string
          created_at?: string
          id?: string
          input_tokens?: number
          ip_hash?: string | null
          last_message_at?: string
          model?: string | null
          output_tokens?: number
          provider?: string | null
          status?: string
          turn_count?: number
          verified_at?: string | null
          verified_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assistant_conversations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_conversations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_messages: {
        Row: {
          company_id: string
          content: NonNullable<Json>
          conversation_id: string
          created_at: string
          id: number
          role: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          content: NonNullable<Json>
          conversation_id: string
          created_at?: string
          id?: never
          role: string
        }
        Update: {
          company_id?: string
          content?: NonNullable<Json>
          conversation_id?: string
          created_at?: string
          id?: never
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_settings: {
        Row: {
          blocked_dates: string[]
          company_id: string
          max_days_ahead: number
          min_lead_hours: number
          retention_days: number
          service_types: NonNullable<Json>
          slot_step_minutes: number
          technician_ids: string[]
          timezone: string
          updated_at: string
          updated_by: string | null
          welcome_message: string
          working_hours: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          blocked_dates?: string[]
          company_id: string
          max_days_ahead?: number
          min_lead_hours?: number
          retention_days?: number
          service_types?: NonNullable<Json>
          slot_step_minutes?: number
          technician_ids?: string[]
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          welcome_message?: string
          working_hours?: NonNullable<Json>
        }
        Update: {
          blocked_dates?: string[]
          company_id?: string
          max_days_ahead?: number
          min_lead_hours?: number
          retention_days?: number
          service_types?: NonNullable<Json>
          slot_step_minutes?: number
          technician_ids?: string[]
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          welcome_message?: string
          working_hours?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "assistant_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      assistant_verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          company_id: string
          consumed_at: string | null
          conversation_id: string
          created_at: string
          email: string
          expires_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          company_id: string
          consumed_at?: string | null
          conversation_id: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          company_id?: string
          consumed_at?: string | null
          conversation_id?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistant_verification_codes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistant_verification_codes_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          city: string | null
          company_id: string
          contact: string | null
          created_at: string
          email: string | null
          id: string
          identification: string | null
          latitude: number | null
          longitude: number | null
          name: string
          neighborhood: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          company_id: string
          contact?: string | null
          created_at?: string
          email?: string | null
          id?: string
          identification?: string | null
          latitude?: number | null
          longitude?: number | null
          name: string
          neighborhood?: string | null
        }
        Update: {
          address?: string | null
          city?: string | null
          company_id?: string
          contact?: string | null
          created_at?: string
          email?: string | null
          id?: string
          identification?: string | null
          latitude?: number | null
          longitude?: number | null
          name?: string
          neighborhood?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          auth: NonNullable<Json>
          created_at: string
          features: NonNullable<Json>
          id: string
          name: string
          slug: string | null
          status: string
          suspended_at: string | null
          suspended_reason: string | null
          tabs: NonNullable<Json>
          theme: NonNullable<Json>
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          auth?: NonNullable<Json>
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          name: string
          slug?: string | null
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tabs?: NonNullable<Json>
          theme?: NonNullable<Json>
          updated_at?: string | null
        }
        Update: {
          auth?: NonNullable<Json>
          created_at?: string
          features?: NonNullable<Json>
          id?: string
          name?: string
          slug?: string | null
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          tabs?: NonNullable<Json>
          theme?: NonNullable<Json>
          updated_at?: string | null
        }
        Relationships: []
      }
      equipment: {
        Row: {
          brand: string | null
          client_id: string | null
          company_id: string
          created_at: string
          description: string | null
          gas_type: Database["public"]["Enums"]["gas_type"] | null
          id: string
          image_url: string | null
          last_maintenance_date: string | null
          location: string | null
          maintenance_frequency: number | null
          name: string
          next_maintenance_notification_sent: boolean | null
          serial_number: string
          status: Database["public"]["Enums"]["equipment_status"]
          voltage: Database["public"]["Enums"]["equipment_voltage"]
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          client_id?: string | null
          company_id: string
          created_at?: string
          description?: string | null
          gas_type?: Database["public"]["Enums"]["gas_type"] | null
          id?: string
          image_url?: string | null
          last_maintenance_date?: string | null
          location?: string | null
          maintenance_frequency?: number | null
          name: string
          next_maintenance_notification_sent?: boolean | null
          serial_number: string
          status?: Database["public"]["Enums"]["equipment_status"]
          voltage?: Database["public"]["Enums"]["equipment_voltage"]
        }
        Update: {
          brand?: string | null
          client_id?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          gas_type?: Database["public"]["Enums"]["gas_type"] | null
          id?: string
          image_url?: string | null
          last_maintenance_date?: string | null
          location?: string | null
          maintenance_frequency?: number | null
          name?: string
          next_maintenance_notification_sent?: boolean | null
          serial_number?: string
          status?: Database["public"]["Enums"]["equipment_status"]
          voltage?: Database["public"]["Enums"]["equipment_voltage"]
        }
        Relationships: [
          {
            foreignKeyName: "equipment_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_orders: {
        Row: {
          created_at: string
          equipment_id: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          equipment_id: string
          id?: string
          order_id: string
        }
        Update: {
          created_at?: string
          equipment_id?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_orders_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_orders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          annulment_reason: string | null
          company_id: string
          concept: string
          created_at: string
          id: string
          is_annulment: boolean
          order_id: string | null
          origin: string
          related_movement_id: string | null
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          annulment_reason?: string | null
          company_id: string
          concept: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          order_id?: string | null
          origin: string
          related_movement_id?: string | null
          user_id: string
          user_name?: string
        }
        Update: {
          amount?: number
          annulment_reason?: string | null
          company_id?: string
          concept?: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          order_id?: string | null
          origin?: string
          related_movement_id?: string | null
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_related_movement_id_fkey"
            columns: ["related_movement_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      incomes: {
        Row: {
          amount: number
          annulment_reason: string | null
          company_id: string
          concept: string
          created_at: string
          id: string
          is_annulment: boolean
          origin: string
          related_movement_id: string | null
          user_id: string
          user_name: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          annulment_reason?: string | null
          company_id: string
          concept: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          origin: string
          related_movement_id?: string | null
          user_id: string
          user_name?: string
        }
        Update: {
          amount?: number
          annulment_reason?: string | null
          company_id?: string
          concept?: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          origin?: string
          related_movement_id?: string | null
          user_id?: string
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "incomes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incomes_related_movement_id_fkey"
            columns: ["related_movement_id"]
            isOneToOne: false
            referencedRelation: "incomes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incomes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          company_id: string
          created_at: string
          id: string
          low_stock_threshold: number
          name: string
          quantity: number
          sku: string
          unit: string
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          low_stock_threshold?: number
          name: string
          quantity?: number
          sku?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          low_stock_threshold?: number
          name?: string
          quantity?: number
          sku?: string
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: []
      }
      inventory_movements: {
        Row: {
          actor_auth_id: string | null
          company_id: string
          created_at: string
          id: number
          inventory_item_id: string
          order_id: string | null
          order_number: number | null
          quantity_after: number
          quantity_delta: number
          reason: string
        }
        ComputedFields: never
        Insert: {
          actor_auth_id?: string | null
          company_id: string
          created_at?: string
          id?: never
          inventory_item_id: string
          order_id?: string | null
          order_number?: number | null
          quantity_after: number
          quantity_delta: number
          reason: string
        }
        Update: {
          actor_auth_id?: string | null
          company_id?: string
          created_at?: string
          id?: never
          inventory_item_id?: string
          order_id?: string | null
          order_number?: number | null
          quantity_after?: number
          quantity_delta?: number
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          company_id: string
          created_at: string
          id: string
          path: string | null
          read: boolean
          text: string
          time_ago: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          company_id: string
          created_at?: string
          id?: string
          path?: string | null
          read?: boolean
          text: string
          time_ago?: string | null
          title: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          id?: string
          path?: string | null
          read?: boolean
          text?: string
          time_ago?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      order_inventory_lines: {
        Row: {
          created_at: string
          id: string
          inventory_item_id: string
          order_id: string
          quantity_out: number
          unit_cost_snapshot: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          inventory_item_id: string
          order_id: string
          quantity_out?: number
          unit_cost_snapshot?: number
        }
        Update: {
          created_at?: string
          id?: string
          inventory_item_id?: string
          order_id?: string
          quantity_out?: number
          unit_cost_snapshot?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_inventory_lines_inventory_item_id_fkey"
            columns: ["inventory_item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_inventory_lines_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          actual_start_date: string | null
          client_id: string | null
          client_name: string | null
          closing_data: Json | null
          company_id: string
          created_at: string
          current_warranty_evidence: Json | null
          description: string
          end_time: string | null
          equipment_ids: string[] | null
          final_evidence: Json | null
          id: string
          initial_evidence: Json | null
          initial_photos: Json | null
          is_under_warranty_review: boolean | null
          last_updated_by: string | null
          name: string
          observations: string | null
          order_number: number
          order_type: Database["public"]["Enums"]["order_type"]
          priority: Database["public"]["Enums"]["priority_level"]
          procedures: Json | null
          scheduled_date: string
          scheduled_end_time: string | null
          service_name: string
          start_time: string | null
          status: Database["public"]["Enums"]["order_status"]
          technician_id: string | null
          time_slot: string
          updated_at: string
          warranty_end_time: string | null
          warranty_expiration: string | null
          warranty_jobs: Json | null
          warranty_notification_sent: boolean | null
          warranty_period: number | null
          warranty_start_time: string | null
        }
        ComputedFields: never
        Insert: {
          actual_start_date?: string | null
          client_id?: string | null
          client_name?: string | null
          closing_data?: Json | null
          company_id: string
          created_at?: string
          current_warranty_evidence?: Json | null
          description?: string
          end_time?: string | null
          equipment_ids?: string[] | null
          final_evidence?: Json | null
          id?: string
          initial_evidence?: Json | null
          initial_photos?: Json | null
          is_under_warranty_review?: boolean | null
          last_updated_by?: string | null
          name: string
          observations?: string | null
          order_number: number
          order_type?: Database["public"]["Enums"]["order_type"]
          priority?: Database["public"]["Enums"]["priority_level"]
          procedures?: Json | null
          scheduled_date: string
          scheduled_end_time?: string | null
          service_name?: string
          start_time?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          technician_id?: string | null
          time_slot: string
          updated_at?: string
          warranty_end_time?: string | null
          warranty_expiration?: string | null
          warranty_jobs?: Json | null
          warranty_notification_sent?: boolean | null
          warranty_period?: number | null
          warranty_start_time?: string | null
        }
        Update: {
          actual_start_date?: string | null
          client_id?: string | null
          client_name?: string | null
          closing_data?: Json | null
          company_id?: string
          created_at?: string
          current_warranty_evidence?: Json | null
          description?: string
          end_time?: string | null
          equipment_ids?: string[] | null
          final_evidence?: Json | null
          id?: string
          initial_evidence?: Json | null
          initial_photos?: Json | null
          is_under_warranty_review?: boolean | null
          last_updated_by?: string | null
          name?: string
          observations?: string | null
          order_number?: number
          order_type?: Database["public"]["Enums"]["order_type"]
          priority?: Database["public"]["Enums"]["priority_level"]
          procedures?: Json | null
          scheduled_date?: string
          scheduled_end_time?: string | null
          service_name?: string
          start_time?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          technician_id?: string | null
          time_slot?: string
          updated_at?: string
          warranty_end_time?: string | null
          warranty_expiration?: string | null
          warranty_jobs?: Json | null
          warranty_notification_sent?: boolean | null
          warranty_period?: number | null
          warranty_start_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          token_hash: string
          used: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          token_hash: string
          used?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          token_hash?: string
          used?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "password_reset_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          company_id: string
          created_at: string | null
          endpoint: string
          id: string
          last_seen_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          company_id: string
          created_at?: string | null
          endpoint: string
          id?: string
          last_seen_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          company_id?: string
          created_at?: string | null
          endpoint?: string
          id?: string
          last_seen_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_company_id_fk"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      seguimientos: {
        Row: {
          action: string | null
          company_id: string
          created_at: string
          description: string | null
          id: string
          new_status: string | null
          order_id: string
          previous_status: string | null
          type: Database["public"]["Enums"]["seguimiento_type"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          new_status?: string | null
          order_id: string
          previous_status?: string | null
          type: Database["public"]["Enums"]["seguimiento_type"]
          user_id?: string | null
        }
        Update: {
          action?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          new_status?: string | null
          order_id?: string
          previous_status?: string | null
          type?: Database["public"]["Enums"]["seguimiento_type"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "seguimientos_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seguimientos_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "seguimientos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          address: string | null
          channel: string
          city: string | null
          client_id: string | null
          company_id: string
          contact_email: string | null
          contact_identification: string | null
          contact_name: string | null
          contact_phone: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          description: string
          equipment_description: string | null
          equipment_ids: NonNullable<Json>
          id: string
          order_id: string | null
          order_type: Database["public"]["Enums"]["order_type"]
          preferred_slots: NonNullable<Json>
          proposed_date: string | null
          proposed_duration_minutes: number | null
          proposed_technician_id: string | null
          proposed_time: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          service_name: string | null
          service_type_id: string | null
          status: Database["public"]["Enums"]["service_request_status"]
          submitted_at: string | null
          suggested_priority: Database["public"]["Enums"]["priority_level"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          channel?: string
          city?: string | null
          client_id?: string | null
          company_id: string
          contact_email?: string | null
          contact_identification?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          equipment_description?: string | null
          equipment_ids?: NonNullable<Json>
          id?: string
          order_id?: string | null
          order_type?: Database["public"]["Enums"]["order_type"]
          preferred_slots?: NonNullable<Json>
          proposed_date?: string | null
          proposed_duration_minutes?: number | null
          proposed_technician_id?: string | null
          proposed_time?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_name?: string | null
          service_type_id?: string | null
          status?: Database["public"]["Enums"]["service_request_status"]
          submitted_at?: string | null
          suggested_priority?: Database["public"]["Enums"]["priority_level"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          channel?: string
          city?: string | null
          client_id?: string | null
          company_id?: string
          contact_email?: string | null
          contact_identification?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          equipment_description?: string | null
          equipment_ids?: NonNullable<Json>
          id?: string
          order_id?: string | null
          order_type?: Database["public"]["Enums"]["order_type"]
          preferred_slots?: NonNullable<Json>
          proposed_date?: string | null
          proposed_duration_minutes?: number | null
          proposed_technician_id?: string | null
          proposed_time?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          service_name?: string | null
          service_type_id?: string | null
          status?: Database["public"]["Enums"]["service_request_status"]
          submitted_at?: string | null
          suggested_priority?: Database["public"]["Enums"]["priority_level"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "assistant_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_proposed_technician_id_fkey"
            columns: ["proposed_technician_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          role: string
          ticket_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          role: string
          ticket_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          role?: string
          ticket_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          company_id: string
          created_at: string
          id: string
          message: string
          status: Database["public"]["Enums"]["support_status"]
          subject: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          message: string
          status?: Database["public"]["Enums"]["support_status"]
          subject: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          message?: string
          status?: Database["public"]["Enums"]["support_status"]
          subject?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      task_participants: {
        Row: {
          created_at: string
          id: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_participants_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          category: string | null
          company_id: string
          completed: boolean
          completed_at: string | null
          created_at: string
          created_by: string | null
          due_date: string | null
          due_date_notification_sent: boolean | null
          files: Json | null
          id: string
          important: boolean
          note: string | null
          participants: Json | null
          reminder: string | null
          reminder_notification_sent: boolean | null
          repeat: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: string | null
          company_id: string
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          due_date_notification_sent?: boolean | null
          files?: Json | null
          id?: string
          important?: boolean
          note?: string | null
          participants?: Json | null
          reminder?: string | null
          reminder_notification_sent?: boolean | null
          repeat?: string | null
          title: string
        }
        Update: {
          assigned_to?: string | null
          category?: string | null
          company_id?: string
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          due_date_notification_sent?: boolean | null
          files?: Json | null
          id?: string
          important?: boolean
          note?: string | null
          participants?: Json | null
          reminder?: string | null
          reminder_notification_sent?: boolean | null
          repeat?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount: number
          annulment_reason: string | null
          company_id: string
          concept: string
          created_at: string
          id: string
          is_annulment: boolean
          method: string
          recipient_id: string
          recipient_name: string
          related_movement_id: string | null
          self_entry: string | null
          sender_id: string
          sender_name: string
          transaction_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          annulment_reason?: string | null
          company_id: string
          concept: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          method: string
          recipient_id: string
          recipient_name?: string
          related_movement_id?: string | null
          self_entry?: string | null
          sender_id: string
          sender_name?: string
          transaction_group_id?: string | null
        }
        Update: {
          amount?: number
          annulment_reason?: string | null
          company_id?: string
          concept?: string
          created_at?: string
          id?: string
          is_annulment?: boolean
          method?: string
          recipient_id?: string
          recipient_name?: string
          related_movement_id?: string | null
          self_entry?: string | null
          sender_id?: string
          sender_name?: string
          transaction_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_related_movement_id_fkey"
            columns: ["related_movement_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          address: string | null
          company_id: string
          created_at: string
          email: string | null
          fcm_token: string | null
          id: string
          identification: string | null
          latitude: number | null
          location_updated_at: string | null
          longitude: number | null
          must_reset_password: boolean
          name: string
          onesignal_player_id: string | null
          push_subscription: string | null
          role: Database["public"]["Enums"]["user_role"]
          signature: string | null
          supabase_auth_id: string | null
          username: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_id: string
          created_at?: string
          email?: string | null
          fcm_token?: string | null
          id?: string
          identification?: string | null
          latitude?: number | null
          location_updated_at?: string | null
          longitude?: number | null
          must_reset_password?: boolean
          name: string
          onesignal_player_id?: string | null
          push_subscription?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          signature?: string | null
          supabase_auth_id?: string | null
          username: string
        }
        Update: {
          address?: string | null
          company_id?: string
          created_at?: string
          email?: string | null
          fcm_token?: string | null
          id?: string
          identification?: string | null
          latitude?: number | null
          location_updated_at?: string | null
          longitude?: number | null
          must_reset_password?: boolean
          name?: string
          onesignal_player_id?: string | null
          push_subscription?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          signature?: string | null
          supabase_auth_id?: string | null
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accounting_annul: {
        Args: { p_id: string; p_kind: string; p_reason?: string }
        Returns: undefined
      }
      accounting_self_transfer: {
        Args: {
          p_amount: number
          p_created_at?: string
          p_from: string
          p_to: string
        }
        Returns: string
      }
      admin_company_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          closed: number
          closed_this_month: number
          company_id: string
          corrective: number
          in_progress: number
          last_activity_at: string
          orders_this_month: number
          orders_total: number
          pending: number
          preventive: number
          users_count: number
        }[]
      }
      admin_company_purge_plan: { Args: { p_company: string }; Returns: Json }
      admin_delete_company_rows: {
        Args: { p_actor: string; p_company: string; p_details?: Json }
        Returns: undefined
      }
      admin_impersonate_start: {
        Args: {
          target_company: string
          target_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: undefined
      }
      admin_impersonate_stop: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      admin_log_action: {
        Args: {
          p_action: string
          p_actor_auth_id: string
          p_company: string
          p_details?: Json
        }
        Returns: undefined
      }
      admin_orders_by_month: {
        Args: { p_months?: number }
        Returns: {
          month: string
          total: number
        }[]
      }
      admin_set_company_status: {
        Args: { p_company: string; p_reason?: string; p_status: string }
        Returns: undefined
      }
      assistant_service_types_valid: { Args: { p: Json }; Returns: boolean }
      assistant_settings_effective: {
        Args: { p_company: string }
        Returns: {
          blocked_dates: string[]
          company_id: string
          max_days_ahead: number
          min_lead_hours: number
          retention_days: number
          service_types: NonNullable<Json>
          slot_step_minutes: number
          technician_ids: string[]
          timezone: string
          updated_at: string
          updated_by: string | null
          welcome_message: string
          working_hours: NonNullable<Json>
        }
        SetofOptions: {
          from: "*"
          to: "assistant_settings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      assistant_working_hours_valid: { Args: { p: Json }; Returns: boolean }
      available_slots: {
        Args: {
          p_company: string
          p_duration_minutes: number
          p_from: string
          p_technician?: string
          p_to: string
        }
        Returns: {
          free_technicians: number
          slot_date: string
          slot_time: string
          technician_ids: string[]
        }[]
      }
      can_configure_assistant: { Args: { p_company: string }; Returns: boolean }
      can_manage_service_requests: {
        Args: { p_company: string }
        Returns: boolean
      }
      confirm_service_request: {
        Args: {
          p_date: string
          p_duration_minutes: number
          p_request: string
          p_technician: string
          p_time: string
        }
        Returns: string
      }
      cron_secret: { Args: Record<PropertyKey, never>; Returns: string }
      current_company_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_user_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      default_built_in_tabs: { Args: Record<PropertyKey, never>; Returns: Json }
      inventory_move: {
        Args: {
          p_delta: number
          p_item: string
          p_order: string
          p_reason: string
        }
        Returns: undefined
      }
      invoke_scheduled_function: { Args: { p_name: string }; Returns: number }
      is_accounting_manager: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_real_super_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      my_company_status: { Args: Record<PropertyKey, never>; Returns: string }
      purge_assistant_transcripts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      reject_service_request: {
        Args: { p_reason: string; p_request: string }
        Returns: undefined
      }
      request_is_service_role: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      storage_object_in_my_company: {
        Args: { p_bucket: string; p_name: string }
        Returns: boolean
      }
      technician_busy_intervals: {
        Args: { p_company: string; p_from: string; p_to: string }
        Returns: {
          busy_end: string
          busy_start: string
          technician_id: string
        }[]
      }
      try_parse_date: { Args: { p: string }; Returns: string }
      try_parse_time: { Args: { p: string }; Returns: string }
      user_can: { Args: { p: string }; Returns: boolean }
      webhook_secret: { Args: Record<PropertyKey, never>; Returns: string }
    }
    Enums: {
      equipment_status: "Activa" | "Inactiva" | "En Mantenimiento" | "Retirada"
      equipment_voltage: "110V" | "220V" | "330V"
      gas_type: "Natural" | "Propano" | "No usa"
      notification_type:
        | "info"
        | "alert"
        | "success"
        | "reminder"
        | "due_date"
        | "expiration"
      order_status: "Pendiente" | "En Progreso" | "Cerrado"
      order_type: "Correctivo" | "Preventivo"
      priority_level: "Baja" | "Media" | "Alta" | "Urgente"
      seguimiento_type:
        | "creacion"
        | "estado"
        | "asignacion"
        | "cierre"
        | "comentario"
        | "reabrio_garantia"
      service_request_status:
        | "borrador"
        | "pendiente"
        | "confirmada"
        | "rechazada"
        | "cancelada"
      support_status: "abierto" | "en_progreso" | "cerrado"
      user_role:
        | "admin"
        | "technician"
        | "supervisor"
        | "developer"
        | "aux_admin"
        | "super_admin"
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
      equipment_status: ["Activa", "Inactiva", "En Mantenimiento", "Retirada"],
      equipment_voltage: ["110V", "220V", "330V"],
      gas_type: ["Natural", "Propano", "No usa"],
      notification_type: [
        "info",
        "alert",
        "success",
        "reminder",
        "due_date",
        "expiration",
      ],
      order_status: ["Pendiente", "En Progreso", "Cerrado"],
      order_type: ["Correctivo", "Preventivo"],
      priority_level: ["Baja", "Media", "Alta", "Urgente"],
      seguimiento_type: [
        "creacion",
        "estado",
        "asignacion",
        "cierre",
        "comentario",
        "reabrio_garantia",
      ],
      service_request_status: [
        "borrador",
        "pendiente",
        "confirmada",
        "rechazada",
        "cancelada",
      ],
      support_status: ["abierto", "en_progreso", "cerrado"],
      user_role: [
        "admin",
        "technician",
        "supervisor",
        "developer",
        "aux_admin",
        "super_admin",
      ],
    },
  },
} as const
