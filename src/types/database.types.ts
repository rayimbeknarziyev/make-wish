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
    PostgrestVersion: '17.1'
  }
  public: {
    Tables: {
      candy_reward_settings: {
        Row: {
          candy_sound: boolean
          celebrations: boolean
          child_id: string
          created_at: string
          delivery_occasion: string
          holiday_date: string
          reward_per_room: number
          shop_available_from: string | null
          shop_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          candy_sound?: boolean
          celebrations?: boolean
          child_id: string
          created_at?: string
          delivery_occasion?: string
          holiday_date?: string
          reward_per_room?: number
          shop_available_from?: string | null
          shop_enabled?: boolean
          updated_at?: string
        }
        Update: {
          candy_sound?: boolean
          celebrations?: boolean
          child_id?: string
          created_at?: string
          delivery_occasion?: string
          holiday_date?: string
          reward_per_room?: number
          shop_available_from?: string | null
          shop_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'candy_reward_settings_child_id_fkey'
            columns: ['child_id']
            isOneToOne: true
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
        ]
      }
      candy_transactions: {
        Row: {
          child_id: string
          completion_event_id: string | null
          created_at: string
          description: string
          gift_redemption_id: string | null
          id: string
          idempotency_key: string
          mission_progress_id: string | null
          reward_per_room: number | null
          signed_amount: number
          transaction_type: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          completion_event_id?: string | null
          created_at?: string
          description: string
          gift_redemption_id?: string | null
          id?: string
          idempotency_key: string
          mission_progress_id?: string | null
          reward_per_room?: number | null
          signed_amount: number
          transaction_type: string
        }
        Update: {
          child_id?: string
          completion_event_id?: string | null
          created_at?: string
          description?: string
          gift_redemption_id?: string | null
          id?: string
          idempotency_key?: string
          mission_progress_id?: string | null
          reward_per_room?: number | null
          signed_amount?: number
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: 'candy_transactions_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'candy_transactions_gift_redemption_id_fkey'
            columns: ['gift_redemption_id']
            isOneToOne: false
            referencedRelation: 'gift_redemptions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'candy_transactions_mission_progress_id_fkey'
            columns: ['mission_progress_id']
            isOneToOne: false
            referencedRelation: 'mission_progress'
            referencedColumns: ['id']
          },
        ]
      }
      character_rooms: {
        Row: {
          assignment_verified: boolean
          crop_box: Json | null
          crop_position: string | null
          day: number
          id: string
          image_path: string
          original_label: string | null
          room_number: number
          source_filename: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assignment_verified?: boolean
          crop_box?: Json | null
          crop_position?: string | null
          day: number
          id?: string
          image_path: string
          original_label?: string | null
          room_number: number
          source_filename?: string | null
          title: string
        }
        Update: {
          assignment_verified?: boolean
          crop_box?: Json | null
          crop_position?: string | null
          day?: number
          id?: string
          image_path?: string
          original_label?: string | null
          room_number?: number
          source_filename?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'character_rooms_day_fkey'
            columns: ['day']
            isOneToOne: false
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
      character_templates: {
        Row: {
          day: number
          default_mission: string
          default_thank_you: string
          introduction: string
        }
        ComputedFields: never
        Insert: {
          day: number
          default_mission: string
          default_thank_you: string
          introduction: string
        }
        Update: {
          day?: number
          default_mission?: string
          default_thank_you?: string
          introduction?: string
        }
        Relationships: [
          {
            foreignKeyName: 'character_templates_day_fkey'
            columns: ['day']
            isOneToOne: true
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
      characters: {
        Row: {
          day: number
          description: string
          image_path: string
          name: string
          particle_type: string
          primary_color: string
          secondary_color: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          day: number
          description: string
          image_path: string
          name: string
          particle_type: string
          primary_color: string
          secondary_color: string
          slug: string
        }
        Update: {
          day?: number
          description?: string
          image_path?: string
          name?: string
          particle_type?: string
          primary_color?: string
          secondary_color?: string
          slug?: string
        }
        Relationships: []
      }
      child_sessions: {
        Row: {
          auth_user_id: string
          child_id: string
          created_at: string
          id: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          child_id: string
          created_at?: string
          id?: string
          revoked_at?: string | null
        }
        Update: {
          auth_user_id?: string
          child_id?: string
          created_at?: string
          id?: string
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'child_sessions_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
        ]
      }
      child_settings: {
        Row: {
          animations_enabled: boolean
          child_id: string
          music_enabled: boolean
          sound_effects_enabled: boolean
          updated_at: string
          voice_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          animations_enabled?: boolean
          child_id: string
          music_enabled?: boolean
          sound_effects_enabled?: boolean
          updated_at?: string
          voice_enabled?: boolean
        }
        Update: {
          animations_enabled?: boolean
          child_id?: string
          music_enabled?: boolean
          sound_effects_enabled?: boolean
          updated_at?: string
          voice_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'child_settings_child_id_fkey'
            columns: ['child_id']
            isOneToOne: true
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
        ]
      }
      children: {
        Row: {
          adventure_start_date: string
          created_at: string
          id: string
          name: string
          parent_id: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adventure_start_date: string
          created_at?: string
          id?: string
          name: string
          parent_id: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          adventure_start_date?: string
          created_at?: string
          id?: string
          name?: string
          parent_id?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'children_parent_id_fkey'
            columns: ['parent_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      daily_missions: {
        Row: {
          child_id: string
          created_at: string
          day: number
          dialogue_text: string
          id: string
          manual_unlock: boolean
          mission_text: string
          thank_you_text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          day: number
          dialogue_text: string
          id?: string
          manual_unlock?: boolean
          mission_text: string
          thank_you_text: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          day?: number
          dialogue_text?: string
          id?: string
          manual_unlock?: boolean
          mission_text?: string
          thank_you_text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'daily_missions_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'daily_missions_day_fkey'
            columns: ['day']
            isOneToOne: false
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
      favorite_gifts: {
        Row: {
          child_id: string
          created_at: string
          gift_id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          gift_id: string
        }
        Update: {
          child_id?: string
          created_at?: string
          gift_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'favorite_gifts_child_id_fkey'
            columns: ['child_id']
            isOneToOne: true
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'favorite_gifts_gift_id_fkey'
            columns: ['gift_id']
            isOneToOne: false
            referencedRelation: 'gifts'
            referencedColumns: ['id']
          },
        ]
      }
      gift_fulfillment: {
        Row: {
          created_at: string
          delivered_at: string | null
          parent_id: string
          private_notes: string
          private_status: string
          purchased_at: string | null
          redemption_id: string
          updated_at: string
          wrapped_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          parent_id: string
          private_notes?: string
          private_status?: string
          purchased_at?: string | null
          redemption_id: string
          updated_at?: string
          wrapped_at?: string | null
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          parent_id?: string
          private_notes?: string
          private_status?: string
          purchased_at?: string | null
          redemption_id?: string
          updated_at?: string
          wrapped_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'gift_fulfillment_parent_id_fkey'
            columns: ['parent_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'gift_fulfillment_redemption_id_fkey'
            columns: ['redemption_id']
            isOneToOne: true
            referencedRelation: 'gift_redemptions'
            referencedColumns: ['id']
          },
        ]
      }
      gift_redemptions: {
        Row: {
          cancelled_at: string | null
          candy_price_paid: number
          child_id: string
          delivery_occasion: string
          gift_description_snapshot: string
          gift_id: string | null
          gift_image_snapshot: string | null
          gift_name_snapshot: string
          holiday_date: string
          id: string
          parent_committed: boolean
          public_status: string
          redeemed_at: string
          redemption_request_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          candy_price_paid: number
          child_id: string
          delivery_occasion: string
          gift_description_snapshot: string
          gift_id?: string | null
          gift_image_snapshot?: string | null
          gift_name_snapshot: string
          holiday_date: string
          id?: string
          parent_committed: boolean
          public_status?: string
          redeemed_at?: string
          redemption_request_id: string
        }
        Update: {
          cancelled_at?: string | null
          candy_price_paid?: number
          child_id?: string
          delivery_occasion?: string
          gift_description_snapshot?: string
          gift_id?: string | null
          gift_image_snapshot?: string | null
          gift_name_snapshot?: string
          holiday_date?: string
          id?: string
          parent_committed?: boolean
          public_status?: string
          redeemed_at?: string
          redemption_request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'gift_redemptions_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'gift_redemptions_gift_id_fkey'
            columns: ['gift_id']
            isOneToOne: false
            referencedRelation: 'gifts'
            referencedColumns: ['id']
          },
        ]
      }
      gifts: {
        Row: {
          allow_multiple_redemptions: boolean
          archived_at: string | null
          available_from: string | null
          available_quantity: number | null
          available_until: string | null
          candy_price: number
          child_id: string
          created_at: string
          delivery_occasion: string
          description: string
          id: string
          image_path: string | null
          name: string
          parent_committed: boolean
          parent_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_multiple_redemptions?: boolean
          archived_at?: string | null
          available_from?: string | null
          available_quantity?: number | null
          available_until?: string | null
          candy_price: number
          child_id: string
          created_at?: string
          delivery_occasion?: string
          description?: string
          id?: string
          image_path?: string | null
          name: string
          parent_committed?: boolean
          parent_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          allow_multiple_redemptions?: boolean
          archived_at?: string | null
          available_from?: string | null
          available_quantity?: number | null
          available_until?: string | null
          candy_price?: number
          child_id?: string
          created_at?: string
          delivery_occasion?: string
          description?: string
          id?: string
          image_path?: string | null
          name?: string
          parent_committed?: boolean
          parent_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'gifts_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'gifts_parent_id_fkey'
            columns: ['parent_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      mission_candy_rewards: {
        Row: {
          child_id: string
          day: number
          reward_per_room: number
        }
        ComputedFields: never
        Insert: {
          child_id: string
          day: number
          reward_per_room: number
        }
        Update: {
          child_id?: string
          day?: number
          reward_per_room?: number
        }
        Relationships: [
          {
            foreignKeyName: 'mission_candy_rewards_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'mission_candy_rewards_day_fkey'
            columns: ['day']
            isOneToOne: false
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
      mission_progress: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          child_id: string
          completion_event_id: string | null
          day: number
          id: string
          status: Database['public']['Enums']['mission_status']
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          child_id: string
          completion_event_id?: string | null
          day: number
          id?: string
          status?: Database['public']['Enums']['mission_status']
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          child_id?: string
          completion_event_id?: string | null
          day?: number
          id?: string
          status?: Database['public']['Enums']['mission_status']
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'mission_progress_approved_by_fkey'
            columns: ['approved_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'mission_progress_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'mission_progress_day_fkey'
            columns: ['day']
            isOneToOne: false
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
      pairing_attempts: {
        Row: {
          attempted_at: string
          auth_user_id: string
          id: number
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          auth_user_id: string
          id?: never
        }
        Update: {
          attempted_at?: string
          auth_user_id?: string
          id?: never
        }
        Relationships: []
      }
      pairing_codes: {
        Row: {
          child_id: string
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
        }
        Update: {
          child_id?: string
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'pairing_codes_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
        ]
      }
      parent_notifications: {
        Row: {
          child_id: string
          created_at: string
          gift_id: string | null
          id: string
          notification_type: string
          parent_id: string
          read_at: string | null
          related_redemption_id: string | null
        }
        ComputedFields: never
        Insert: {
          child_id: string
          created_at?: string
          gift_id?: string | null
          id?: string
          notification_type: string
          parent_id: string
          read_at?: string | null
          related_redemption_id?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string
          gift_id?: string | null
          id?: string
          notification_type?: string
          parent_id?: string
          read_at?: string | null
          related_redemption_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'parent_notifications_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'parent_notifications_gift_id_fkey'
            columns: ['gift_id']
            isOneToOne: false
            referencedRelation: 'gifts'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'parent_notifications_parent_id_fkey'
            columns: ['parent_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'parent_notifications_related_redemption_id_fkey'
            columns: ['related_redemption_id']
            isOneToOne: false
            referencedRelation: 'gift_redemptions'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      room_customizations: {
        Row: {
          child_id: string
          day: number
          restoration_message: string
          room_number: number
          title: string
        }
        ComputedFields: never
        Insert: {
          child_id: string
          day: number
          restoration_message?: string
          room_number: number
          title: string
        }
        Update: {
          child_id?: string
          day?: number
          restoration_message?: string
          room_number?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'room_customizations_child_id_fkey'
            columns: ['child_id']
            isOneToOne: false
            referencedRelation: 'children'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'room_customizations_day_fkey'
            columns: ['day']
            isOneToOne: false
            referencedRelation: 'characters'
            referencedColumns: ['day']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adventure_state: { Args: { p_child?: string }; Returns: Json }
      approve_mission: {
        Args: { p_child: string; p_day: number }
        Returns: undefined
      }
      backfill_candy_rewards: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      can_access_child: { Args: { p_child: string }; Returns: boolean }
      can_read_gift_image: { Args: { p_path: string }; Returns: boolean }
      cancel_gift_redemption: {
        Args: { p_redemption: string }
        Returns: undefined
      }
      candy_balance: { Args: { p_child: string }; Returns: number }
      candy_potential: {
        Args: { p_child: string; p_deadline?: string }
        Returns: Json
      }
      create_child: {
        Args: { p_name: string; p_start: string; p_timezone: string }
        Returns: string
      }
      day_unlocked: {
        Args: { p_child: string; p_day: number }
        Returns: boolean
      }
      edit_mission: {
        Args: {
          p_child: string
          p_day: number
          p_dialogue: string
          p_messages: string[]
          p_mission: string
          p_thanks: string
          p_titles: string[]
        }
        Returns: undefined
      }
      favorite_gift: {
        Args: { p_child: string; p_gift?: string }
        Returns: undefined
      }
      generate_pairing_code: { Args: { p_child: string }; Returns: string }
      gift_visible: { Args: { p_gift: string }; Returns: boolean }
      is_parent: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_children: {
        Args: Record<PropertyKey, never>
        Returns: {
          adventure_start_date: string
          created_at: string
          id: string
          name: string
          parent_id: string
          timezone: string
          updated_at: string
        }[]
        SetofOptions: {
          from: '*'
          to: 'children'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_devices: {
        Args: { p_child: string }
        Returns: {
          auth_user_id: string
          child_id: string
          created_at: string
          id: string
          revoked_at: string | null
        }[]
        SetofOptions: {
          from: '*'
          to: 'child_sessions'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      owns_child: { Args: { p_child: string }; Returns: boolean }
      read_parent_notifications: {
        Args: { p_child: string }
        Returns: undefined
      }
      redeem_gift: {
        Args: {
          p_child: string
          p_expected_price: number
          p_gift: string
          p_request: string
        }
        Returns: Json
      }
      redeem_pairing_code: { Args: { p_code: string }; Returns: string }
      require_owner: { Args: { p_child: string }; Returns: undefined }
      reset_progress: { Args: { p_child: string }; Returns: undefined }
      reverse_approval: {
        Args: { p_child: string; p_day: number }
        Returns: undefined
      }
      revoke_device: { Args: { p_device: string }; Returns: undefined }
      save_gift: {
        Args: { p_child: string; p_data: Json; p_gift?: string }
        Returns: string
      }
      save_reward_settings: {
        Args: { p_child: string; p_settings: Json }
        Returns: undefined
      }
      save_settings: {
        Args: {
          p_animations: boolean
          p_child: string
          p_music: boolean
          p_sound: boolean
          p_voice: boolean
        }
        Returns: undefined
      }
      set_gift_fulfillment: {
        Args: { p_notes: string; p_redemption: string; p_status: string }
        Returns: undefined
      }
      shop_state: { Args: { p_child?: string }; Returns: Json }
      submit_mission: {
        Args: { p_child: string; p_day: number }
        Returns: undefined
      }
      unlock_day: {
        Args: { p_child: string; p_day: number }
        Returns: undefined
      }
      update_child: {
        Args: {
          p_child: string
          p_name: string
          p_start: string
          p_timezone: string
        }
        Returns: undefined
      }
      warn_gift_budgets: { Args: { p_child: string }; Returns: undefined }
    }
    Enums: {
      mission_status: 'not_started' | 'pending' | 'completed'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      mission_status: ['not_started', 'pending', 'completed'],
    },
  },
} as const
