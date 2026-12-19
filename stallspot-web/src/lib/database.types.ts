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
  public: {
    Tables: {
      allocation_proposals: {
        Row: {
          created_at: string
          event_id: string
          expires_at: string | null
          id: string
          organizer_message: string | null
          price_amount: number | null
          proposed_by: string | null
          request_id: string
          responded_at: string | null
          stall_id: string
          status: Database["public"]["Enums"]["allocation_status"]
          updated_at: string
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          expires_at?: string | null
          id?: string
          organizer_message?: string | null
          price_amount?: number | null
          proposed_by?: string | null
          request_id: string
          responded_at?: string | null
          stall_id: string
          status?: Database["public"]["Enums"]["allocation_status"]
          updated_at?: string
          vendor_user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          expires_at?: string | null
          id?: string
          organizer_message?: string | null
          price_amount?: number | null
          proposed_by?: string | null
          request_id?: string
          responded_at?: string | null
          stall_id?: string
          status?: Database["public"]["Enums"]["allocation_status"]
          updated_at?: string
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "allocation_proposals_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocation_proposals_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocation_proposals_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocation_proposals_stall_id_event_id_fkey"
            columns: ["stall_id", "event_id"]
            isOneToOne: false
            referencedRelation: "event_stalls"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "allocation_proposals_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      assistance_internal_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistance_internal_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_internal_notes_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "assistance_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      assistance_messages: {
        Row: {
          author_id: string
          author_side: string
          body: string
          created_at: string
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_side: string
          body: string
          created_at?: string
          id?: string
          request_id: string
        }
        Update: {
          author_id?: string
          author_side?: string
          body?: string
          created_at?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistance_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "assistance_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      assistance_requests: {
        Row: {
          assigned_staff_id: string | null
          attachment_path: string | null
          booking_id: string | null
          category: string
          created_at: string
          description: string
          event_id: string
          id: string
          idempotency_key: string | null
          organizer_id: string
          stall_id: string | null
          status: Database["public"]["Enums"]["assistance_status"]
          updated_at: string
          urgency: Database["public"]["Enums"]["assistance_urgency"]
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_staff_id?: string | null
          attachment_path?: string | null
          booking_id?: string | null
          category: string
          created_at?: string
          description: string
          event_id: string
          id?: string
          idempotency_key?: string | null
          organizer_id: string
          stall_id?: string | null
          status?: Database["public"]["Enums"]["assistance_status"]
          updated_at?: string
          urgency?: Database["public"]["Enums"]["assistance_urgency"]
          vendor_user_id: string
        }
        Update: {
          assigned_staff_id?: string | null
          attachment_path?: string | null
          booking_id?: string | null
          category?: string
          created_at?: string
          description?: string
          event_id?: string
          id?: string
          idempotency_key?: string | null
          organizer_id?: string
          stall_id?: string | null
          status?: Database["public"]["Enums"]["assistance_status"]
          updated_at?: string
          urgency?: Database["public"]["Enums"]["assistance_urgency"]
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistance_requests_assigned_staff_id_fkey"
            columns: ["assigned_staff_id"]
            isOneToOne: false
            referencedRelation: "organizer_staff_memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_requests_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_requests_stall_id_fkey"
            columns: ["stall_id"]
            isOneToOne: false
            referencedRelation: "event_stalls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_requests_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          event_id: string | null
          from_state: string | null
          id: number
          metadata: NonNullable<Json>
          organizer_id: string | null
          reason: string | null
          to_state: string | null
          vendor_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          event_id?: string | null
          from_state?: string | null
          id?: never
          metadata?: NonNullable<Json>
          organizer_id?: string | null
          reason?: string | null
          to_state?: string | null
          vendor_user_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          event_id?: string | null
          from_state?: string | null
          id?: never
          metadata?: NonNullable<Json>
          organizer_id?: string | null
          reason?: string | null
          to_state?: string | null
          vendor_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          category_id: string | null
          created_at: string
          event_id: string
          id: string
          idempotency_key: string | null
          needs_power: boolean
          notes: string | null
          organizer_id: string
          preferred_stall_id: string | null
          source: string
          space_needs: string | null
          status: Database["public"]["Enums"]["request_status"]
          status_reason: string | null
          updated_at: string
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          event_id: string
          id?: string
          idempotency_key?: string | null
          needs_power?: boolean
          notes?: string | null
          organizer_id: string
          preferred_stall_id?: string | null
          source?: string
          space_needs?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          status_reason?: string | null
          updated_at?: string
          vendor_user_id: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          event_id?: string
          id?: string
          idempotency_key?: string | null
          needs_power?: boolean
          notes?: string | null
          organizer_id?: string
          preferred_stall_id?: string | null
          source?: string
          space_needs?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          status_reason?: string | null
          updated_at?: string
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "event_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_preferred_stall_id_fkey"
            columns: ["preferred_stall_id"]
            isOneToOne: false
            referencedRelation: "event_stalls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          allocation_id: string
          amount_due: number | null
          cancelled_reason: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          currency: string
          event_id: string
          id: string
          organizer_id: string
          reference: string
          request_id: string
          stall_id: string
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          allocation_id: string
          amount_due?: number | null
          cancelled_reason?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          event_id: string
          id?: string
          organizer_id: string
          reference?: string
          request_id: string
          stall_id: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          vendor_user_id: string
        }
        Update: {
          allocation_id?: string
          amount_due?: number | null
          cancelled_reason?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          currency?: string
          event_id?: string
          id?: string
          organizer_id?: string
          reference?: string
          request_id?: string
          stall_id?: string
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_allocation_id_fkey"
            columns: ["allocation_id"]
            isOneToOne: true
            referencedRelation: "allocation_proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_stall_id_event_id_fkey"
            columns: ["stall_id", "event_id"]
            isOneToOne: false
            referencedRelation: "event_stalls"
            referencedColumns: ["id", "event_id"]
          },
          {
            foreignKeyName: "bookings_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_prospects: {
        Row: {
          buzz_id: string | null
          category: string | null
          city: string | null
          contact_source: string | null
          created_at: string
          email: string | null
          first_seen: string
          id: string
          instagram: string | null
          invite_body: string | null
          invite_edited_at: string | null
          invite_subject: string | null
          joined_user: string | null
          last_checked: string | null
          name: string
          phone: string | null
          seen_at: string | null
          stage: string
          status: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          buzz_id?: string | null
          category?: string | null
          city?: string | null
          contact_source?: string | null
          created_at?: string
          email?: string | null
          first_seen?: string
          id?: string
          instagram?: string | null
          invite_body?: string | null
          invite_edited_at?: string | null
          invite_subject?: string | null
          joined_user?: string | null
          last_checked?: string | null
          name: string
          phone?: string | null
          seen_at?: string | null
          stage?: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          buzz_id?: string | null
          category?: string | null
          city?: string | null
          contact_source?: string | null
          created_at?: string
          email?: string | null
          first_seen?: string
          id?: string
          instagram?: string | null
          invite_body?: string | null
          invite_edited_at?: string | null
          invite_subject?: string | null
          joined_user?: string | null
          last_checked?: string | null
          name?: string
          phone?: string | null
          seen_at?: string | null
          stage?: string
          status?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_prospects_joined_user_fkey"
            columns: ["joined_user"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      census_sources: {
        Row: {
          city: string | null
          first_read: string
          found: number
          last_read: string
          topic: string
          url: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          first_read?: string
          found?: number
          last_read?: string
          topic: string
          url: string
        }
        Update: {
          city?: string | null
          first_read?: string
          found?: number
          last_read?: string
          topic?: string
          url?: string
        }
        Relationships: []
      }
      community_groups: {
        Row: {
          audience: string
          city: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          link: string
          moderator: string
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          link: string
          moderator: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          audience?: string
          city?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          link?: string
          moderator?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          amount_off: number | null
          code: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          first_purchase_only: boolean
          id: string
          is_active: boolean
          max_redemptions: number | null
          percent_off: number | null
          plan_ids: string[] | null
          starts_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_off?: number | null
          code: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          first_purchase_only?: boolean
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          percent_off?: number | null
          plan_ids?: string[] | null
          starts_at?: string | null
          updated_at?: string
        }
        Update: {
          amount_off?: number | null
          code?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          first_purchase_only?: boolean
          id?: string
          is_active?: boolean
          max_redemptions?: number | null
          percent_off?: number | null
          plan_ids?: string[] | null
          starts_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupons_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_categories: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_open: boolean
          max_count: number | null
          name: string
          sort_order: number
          target_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_open?: boolean
          max_count?: number | null
          name: string
          sort_order?: number
          target_count?: number | null
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_open?: boolean
          max_count?: number | null
          name?: string
          sort_order?: number
          target_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "event_categories_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_claim_invites: {
        Row: {
          channel: string
          claimed_at: string | null
          claimed_by_org: string | null
          contact_email: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          event_id: string
          expires_at: string
          id: string
          note: string | null
          opened_at: string | null
          sent_at: string | null
          status: string
          token_hash: string
          updated_at: string
          watch_until: string | null
        }
        ComputedFields: never
        Insert: {
          channel?: string
          claimed_at?: string | null
          claimed_by_org?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          event_id: string
          expires_at?: string
          id?: string
          note?: string | null
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          token_hash: string
          updated_at?: string
          watch_until?: string | null
        }
        Update: {
          channel?: string
          claimed_at?: string | null
          claimed_by_org?: string | null
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          event_id?: string
          expires_at?: string
          id?: string
          note?: string | null
          opened_at?: string | null
          sent_at?: string | null
          status?: string
          token_hash?: string
          updated_at?: string
          watch_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_claim_invites_claimed_by_org_fkey"
            columns: ["claimed_by_org"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_claim_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_claim_invites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_layouts: {
        Row: {
          created_at: string
          event_id: string
          height_px: number | null
          id: string
          is_current: boolean
          mime_type: string
          storage_path: string
          width_px: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          height_px?: number | null
          id?: string
          is_current?: boolean
          mime_type: string
          storage_path: string
          width_px?: number | null
        }
        Update: {
          created_at?: string
          event_id?: string
          height_px?: number | null
          id?: string
          is_current?: boolean
          mime_type?: string
          storage_path?: string
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "event_layouts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_payment_settings: {
        Row: {
          event_id: string
          instructions: string
          payee_name: string | null
          updated_at: string
          upi_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          instructions: string
          payee_name?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Update: {
          event_id?: string
          instructions?: string
          payee_name?: string | null
          updated_at?: string
          upi_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_payment_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_stall_markers: {
        Row: {
          created_at: string
          layout_id: string
          stall_id: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          layout_id: string
          stall_id: string
          x: number
          y: number
        }
        Update: {
          created_at?: string
          layout_id?: string
          stall_id?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "event_stall_markers_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "event_layouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_stall_markers_stall_id_fkey"
            columns: ["stall_id"]
            isOneToOne: true
            referencedRelation: "event_stalls"
            referencedColumns: ["id"]
          },
        ]
      }
      event_stalls: {
        Row: {
          base_status: Database["public"]["Enums"]["stall_base_status"]
          category_id: string | null
          code: string
          created_at: string
          currency: string
          description: string | null
          dimensions: string | null
          event_id: string
          has_power: boolean
          id: string
          price_amount: number | null
          sort_order: number
          updated_at: string
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          base_status?: Database["public"]["Enums"]["stall_base_status"]
          category_id?: string | null
          code: string
          created_at?: string
          currency?: string
          description?: string | null
          dimensions?: string | null
          event_id: string
          has_power?: boolean
          id?: string
          price_amount?: number | null
          sort_order?: number
          updated_at?: string
          zone?: string | null
        }
        Update: {
          base_status?: Database["public"]["Enums"]["stall_base_status"]
          category_id?: string | null
          code?: string
          created_at?: string
          currency?: string
          description?: string | null
          dimensions?: string | null
          event_id?: string
          has_power?: boolean
          id?: string
          price_amount?: number | null
          sort_order?: number
          updated_at?: string
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_stalls_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "event_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_stalls_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_vendor_invites: {
        Row: {
          created_at: string
          created_by: string | null
          event_id: string
          expires_at: string
          id: string
          message: string | null
          organizer_id: string
          request_id: string | null
          responded_at: string | null
          stall_id: string | null
          status: string
          updated_at: string
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          event_id: string
          expires_at?: string
          id?: string
          message?: string | null
          organizer_id: string
          request_id?: string | null
          responded_at?: string | null
          stall_id?: string | null
          status?: string
          updated_at?: string
          vendor_user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          event_id?: string
          expires_at?: string
          id?: string
          message?: string | null
          organizer_id?: string
          request_id?: string | null
          responded_at?: string | null
          stall_id?: string | null
          status?: string
          updated_at?: string
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_vendor_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_vendor_invites_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_vendor_invites_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_vendor_invites_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "booking_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_vendor_invites_stall_id_fkey"
            columns: ["stall_id"]
            isOneToOne: false
            referencedRelation: "event_stalls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_vendor_invites_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      events: {
        Row: {
          allow_callback: boolean
          allow_enquiry: boolean
          booking_info: string | null
          booking_requires_approval: boolean
          cancellation_policy: string | null
          capacity: number | null
          category: string
          city: string | null
          compliance_declared_at: string | null
          compliance_declared_by: string | null
          country: string
          cover_credit: string | null
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          external_url: string | null
          geo_city_id: number | null
          geo_state_id: number | null
          id: string
          is_original: boolean
          listed_from: string | null
          listing_only: boolean
          operating_mode: Database["public"]["Enums"]["event_mode"]
          organizer_id: string | null
          pricing_display: string | null
          proposal_hold_hours: number | null
          published_at: string | null
          region: string | null
          registration_closes_at: string | null
          registration_opens_at: string | null
          rules: string | null
          slug: string
          staff_prepared: boolean
          stall_presentation: Database["public"]["Enums"]["stall_presentation"]
          starts_at: string | null
          status: Database["public"]["Enums"]["event_status"]
          timezone: string
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          allow_callback?: boolean
          allow_enquiry?: boolean
          booking_info?: string | null
          booking_requires_approval?: boolean
          cancellation_policy?: string | null
          capacity?: number | null
          category?: string
          city?: string | null
          compliance_declared_at?: string | null
          compliance_declared_by?: string | null
          country?: string
          cover_credit?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          external_url?: string | null
          geo_city_id?: number | null
          geo_state_id?: number | null
          id?: string
          is_original?: boolean
          listed_from?: string | null
          listing_only?: boolean
          operating_mode?: Database["public"]["Enums"]["event_mode"]
          organizer_id?: string | null
          pricing_display?: string | null
          proposal_hold_hours?: number | null
          published_at?: string | null
          region?: string | null
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          rules?: string | null
          slug: string
          staff_prepared?: boolean
          stall_presentation?: Database["public"]["Enums"]["stall_presentation"]
          starts_at?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          timezone?: string
          title: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          visibility?: string
        }
        Update: {
          allow_callback?: boolean
          allow_enquiry?: boolean
          booking_info?: string | null
          booking_requires_approval?: boolean
          cancellation_policy?: string | null
          capacity?: number | null
          category?: string
          city?: string | null
          compliance_declared_at?: string | null
          compliance_declared_by?: string | null
          country?: string
          cover_credit?: string | null
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          external_url?: string | null
          geo_city_id?: number | null
          geo_state_id?: number | null
          id?: string
          is_original?: boolean
          listed_from?: string | null
          listing_only?: boolean
          operating_mode?: Database["public"]["Enums"]["event_mode"]
          organizer_id?: string | null
          pricing_display?: string | null
          proposal_hold_hours?: number | null
          published_at?: string | null
          region?: string | null
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          rules?: string | null
          slug?: string
          staff_prepared?: boolean
          stall_presentation?: Database["public"]["Enums"]["stall_presentation"]
          starts_at?: string | null
          status?: Database["public"]["Enums"]["event_status"]
          timezone?: string
          title?: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_compliance_declared_by_fkey"
            columns: ["compliance_declared_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_geo_city_id_fkey"
            columns: ["geo_city_id"]
            isOneToOne: false
            referencedRelation: "geo_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_geo_state_id_fkey"
            columns: ["geo_state_id"]
            isOneToOne: false
            referencedRelation: "geo_states"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_cities: {
        Row: {
          country_code: string
          id: number
          lat: number | null
          lng: number | null
          name: string
          population: number | null
          state_id: number
          timezone: string | null
        }
        ComputedFields: never
        Insert: {
          country_code: string
          id: number
          lat?: number | null
          lng?: number | null
          name: string
          population?: number | null
          state_id: number
          timezone?: string | null
        }
        Update: {
          country_code?: string
          id?: number
          lat?: number | null
          lng?: number | null
          name?: string
          population?: number | null
          state_id?: number
          timezone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "geo_cities_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "geo_countries"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "geo_cities_state_id_fkey"
            columns: ["state_id"]
            isOneToOne: false
            referencedRelation: "geo_states"
            referencedColumns: ["id"]
          },
        ]
      }
      geo_countries: {
        Row: {
          code: string
          currency: string | null
          emoji: string | null
          name: string
          phone_code: string | null
          timezone: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          currency?: string | null
          emoji?: string | null
          name: string
          phone_code?: string | null
          timezone?: string | null
        }
        Update: {
          code?: string
          currency?: string | null
          emoji?: string | null
          name?: string
          phone_code?: string | null
          timezone?: string | null
        }
        Relationships: []
      }
      geo_states: {
        Row: {
          code: string | null
          country_code: string
          id: number
          kind: string | null
          lat: number | null
          lng: number | null
          name: string
          timezone: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          country_code: string
          id: number
          kind?: string | null
          lat?: number | null
          lng?: number | null
          name: string
          timezone?: string | null
        }
        Update: {
          code?: string | null
          country_code?: string
          id?: number
          kind?: string | null
          lat?: number | null
          lng?: number | null
          name?: string
          timezone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "geo_states_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "geo_countries"
            referencedColumns: ["code"]
          },
        ]
      }
      lead_internal_notes: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          lead_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_internal_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_internal_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "vendor_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          age_confirmed: boolean
          id: string
          source: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          age_confirmed: boolean
          id?: string
          source?: string
          user_id: string
          version: string
        }
        Update: {
          accepted_at?: string
          age_confirmed?: boolean
          id?: string
          source?: string
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "legal_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_views: {
        Row: {
          day: string
          event_id: string
          n: number
        }
        ComputedFields: never
        Insert: {
          day: string
          event_id: string
          n?: number
        }
        Update: {
          day?: string
          event_id?: string
          n?: number
        }
        Relationships: [
          {
            foreignKeyName: "listing_views_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          dedupe_key: string
          deep_link: string | null
          entity_id: string | null
          entity_type: string
          event_id: string | null
          id: string
          kind: string
          read_at: string | null
          recipient_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          dedupe_key: string
          deep_link?: string | null
          entity_id?: string | null
          entity_type: string
          event_id?: string | null
          id?: string
          kind: string
          read_at?: string | null
          recipient_id: string
          title: string
        }
        Update: {
          body?: string | null
          created_at?: string
          dedupe_key?: string
          deep_link?: string | null
          entity_id?: string | null
          entity_type?: string
          event_id?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_private_details: {
        Row: {
          contact_email: string | null
          contact_phone: string | null
          gst_number: string | null
          legal_name: string | null
          organizer_id: string
          reviewed_by: string | null
          status_reason: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          contact_phone?: string | null
          gst_number?: string | null
          legal_name?: string | null
          organizer_id: string
          reviewed_by?: string | null
          status_reason?: string | null
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          contact_phone?: string | null
          gst_number?: string | null
          legal_name?: string | null
          organizer_id?: string
          reviewed_by?: string | null
          status_reason?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizer_private_details_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: true
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_private_details_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_profiles: {
        Row: {
          city: string | null
          created_at: string
          display_name: string
          geo_city_id: number | null
          host_type: string
          id: string
          owner_user_id: string
          reviewed_at: string | null
          status: Database["public"]["Enums"]["organizer_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          display_name: string
          geo_city_id?: number | null
          host_type?: string
          id?: string
          owner_user_id: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["organizer_status"]
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          display_name?: string
          geo_city_id?: number | null
          host_type?: string
          id?: string
          owner_user_id?: string
          reviewed_at?: string | null
          status?: Database["public"]["Enums"]["organizer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizer_profiles_geo_city_id_fkey"
            columns: ["geo_city_id"]
            isOneToOne: false
            referencedRelation: "geo_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_profiles_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_staff_memberships: {
        Row: {
          created_at: string
          created_by: string | null
          display_label: string | null
          event_id: string | null
          id: string
          organizer_id: string
          permissions: string[]
          staff_code: string
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          display_label?: string | null
          event_id?: string | null
          id?: string
          organizer_id: string
          permissions?: string[]
          staff_code: string
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          display_label?: string | null
          event_id?: string | null
          id?: string
          organizer_id?: string
          permissions?: string[]
          staff_code?: string
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizer_staff_memberships_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_staff_memberships_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_staff_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_event_fk"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      organizer_subscriptions: {
        Row: {
          activated_by: string | null
          activation_note: string | null
          created_at: string
          ends_at: string | null
          event_quota: number
          id: string
          organizer_id: string
          plan_id: string
          plan_snapshot: NonNullable<Json>
          starts_at: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_by?: string | null
          activation_note?: string | null
          created_at?: string
          ends_at?: string | null
          event_quota: number
          id?: string
          organizer_id: string
          plan_id: string
          plan_snapshot: NonNullable<Json>
          starts_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Update: {
          activated_by?: string | null
          activation_note?: string | null
          created_at?: string
          ends_at?: string | null
          event_quota?: number
          id?: string
          organizer_id?: string
          plan_id?: string
          plan_snapshot?: NonNullable<Json>
          starts_at?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizer_subscriptions_activated_by_fkey"
            columns: ["activated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_subscriptions_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organizer_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      outreach_opt_outs: {
        Row: {
          created_at: string
          email_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_hash: string
        }
        Update: {
          created_at?: string
          email_hash?: string
        }
        Relationships: []
      }
      partner_prospects: {
        Row: {
          buzz_ref: string | null
          city: string | null
          contact_source: string | null
          created_at: string
          email: string | null
          first_seen: string
          id: string
          instagram: string | null
          invite_body: string | null
          invite_edited_at: string | null
          invite_subject: string | null
          joined_org: string | null
          kind: string
          last_checked: string | null
          name: string
          phone: string | null
          status: string
          updated_at: string
          website: string | null
          what: string | null
        }
        ComputedFields: never
        Insert: {
          buzz_ref?: string | null
          city?: string | null
          contact_source?: string | null
          created_at?: string
          email?: string | null
          first_seen?: string
          id?: string
          instagram?: string | null
          invite_body?: string | null
          invite_edited_at?: string | null
          invite_subject?: string | null
          joined_org?: string | null
          kind: string
          last_checked?: string | null
          name: string
          phone?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          what?: string | null
        }
        Update: {
          buzz_ref?: string | null
          city?: string | null
          contact_source?: string | null
          created_at?: string
          email?: string | null
          first_seen?: string
          id?: string
          instagram?: string | null
          invite_body?: string | null
          invite_edited_at?: string | null
          invite_subject?: string | null
          joined_org?: string | null
          kind?: string
          last_checked?: string | null
          name?: string
          phone?: string | null
          status?: string
          updated_at?: string
          website?: string | null
          what?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partner_prospects_joined_org_fkey"
            columns: ["joined_org"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_evidence: {
        Row: {
          amount_paid: number | null
          booking_id: string
          created_at: string
          id: string
          reference: string
          review_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["payment_status"]
          storage_path: string | null
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number | null
          booking_id: string
          created_at?: string
          id?: string
          reference: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          storage_path?: string | null
          vendor_user_id: string
        }
        Update: {
          amount_paid?: number | null
          booking_id?: string
          created_at?: string
          id?: string
          reference?: string
          review_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          storage_path?: string | null
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_evidence_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_evidence_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_evidence_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_orders: {
        Row: {
          amount_due: number
          coupon_id: string | null
          created_at: string
          discount: number
          id: string
          list_price: number
          organizer_id: string
          payment_reference: string | null
          plan_id: string
          plan_snapshot: NonNullable<Json>
          proof_path: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["plan_order_status"]
          submitted_at: string | null
          subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_due: number
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          list_price: number
          organizer_id: string
          payment_reference?: string | null
          plan_id: string
          plan_snapshot: NonNullable<Json>
          proof_path?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["plan_order_status"]
          submitted_at?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_due?: number
          coupon_id?: string | null
          created_at?: string
          discount?: number
          id?: string
          list_price?: number
          organizer_id?: string
          payment_reference?: string | null
          plan_id?: string
          plan_snapshot?: NonNullable<Json>
          proof_path?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["plan_order_status"]
          submitted_at?: string | null
          subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_orders_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_orders_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_orders_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_orders_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "organizer_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
        ComputedFields: never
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
      reports: {
        Row: {
          acknowledged_at: string | null
          created_at: string
          event_id: string | null
          handled_by: string | null
          id: string
          kind: string
          message: string
          reason: string
          reporter_contact: string | null
          reporter_id: string | null
          reporter_name: string | null
          resolution: string | null
          resolved_at: string | null
          status: Database["public"]["Enums"]["report_status"]
          ticket: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          created_at?: string
          event_id?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          message: string
          reason: string
          reporter_contact?: string | null
          reporter_id?: string | null
          reporter_name?: string | null
          resolution?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          ticket?: string
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          created_at?: string
          event_id?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          message?: string
          reason?: string
          reporter_contact?: string | null
          reporter_id?: string | null
          reporter_name?: string | null
          resolution?: string | null
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          ticket?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_handled_by_fkey"
            columns: ["handled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_lead_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          lead_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          lead_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          lead_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_lead_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_lead_notes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "sales_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_leads: {
        Row: {
          business: string | null
          category: string | null
          city: string | null
          created_at: string
          created_by: string | null
          email: string | null
          event_id: string | null
          follow_up_at: string | null
          id: string
          instagram: string | null
          kind: string
          linked_user_id: string | null
          lost_reason: string | null
          name: string
          next_step: string | null
          owner_id: string | null
          phone: string | null
          source: string
          stage: string
          stage_changed_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business?: string | null
          category?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id?: string | null
          follow_up_at?: string | null
          id?: string
          instagram?: string | null
          kind?: string
          linked_user_id?: string | null
          lost_reason?: string | null
          name: string
          next_step?: string | null
          owner_id?: string | null
          phone?: string | null
          source?: string
          stage?: string
          stage_changed_at?: string
          updated_at?: string
        }
        Update: {
          business?: string | null
          category?: string | null
          city?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          event_id?: string | null
          follow_up_at?: string | null
          id?: string
          instagram?: string | null
          kind?: string
          linked_user_id?: string | null
          lost_reason?: string | null
          name?: string
          next_step?: string | null
          owner_id?: string | null
          phone?: string | null
          source?: string
          stage?: string
          stage_changed_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_leads_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_leads_linked_user_id_fkey"
            columns: ["linked_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_leads_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_events: {
        Row: {
          created_at: string
          event_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          description: string | null
          duration_days: number
          event_quota: number
          id: string
          is_active: boolean
          is_published: boolean
          name: string
          price_amount: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          duration_days: number
          event_quota: number
          id?: string
          is_active?: boolean
          is_published?: boolean
          name: string
          price_amount?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          description?: string | null
          duration_days?: number
          event_quota?: number
          id?: string
          is_active?: boolean
          is_published?: boolean
          name?: string
          price_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_plans_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      support_ticket_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          is_reply: boolean
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          is_reply?: boolean
          ticket_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          is_reply?: boolean
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_ticket_notes_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          channel: string
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          event_id: string | null
          follow_up_at: string | null
          id: string
          priority: string
          ref: string
          resolved_at: string | null
          status: string
          subject: string
          topic: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          channel?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          follow_up_at?: string | null
          id?: string
          priority?: string
          ref?: string
          resolved_at?: string | null
          status?: string
          subject: string
          topic?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          channel?: string
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          follow_up_at?: string | null
          id?: string
          priority?: string
          ref?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          topic?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          created_by: string | null
          emergency_contact: string | null
          employee_code: string
          ends_on: string | null
          full_name: string
          id: string
          joined_on: string
          notes: string | null
          phone: string | null
          photo_path: string | null
          role_code: string
          status: string
          title: string | null
          updated_at: string
          user_id: string | null
          work_email: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          emergency_contact?: string | null
          employee_code: string
          ends_on?: string | null
          full_name: string
          id?: string
          joined_on?: string
          notes?: string | null
          phone?: string | null
          photo_path?: string | null
          role_code: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string | null
          work_email?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          emergency_contact?: string | null
          employee_code?: string
          ends_on?: string | null
          full_name?: string
          id?: string
          joined_on?: string
          notes?: string | null
          phone?: string | null
          photo_path?: string | null
          role_code?: string
          status?: string
          title?: string | null
          updated_at?: string
          user_id?: string | null
          work_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_members_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_role_memberships: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          organizer_id: string | null
          role: Database["public"]["Enums"]["membership_role"]
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          organizer_id?: string | null
          role: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          organizer_id?: string | null
          role?: Database["public"]["Enums"]["membership_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_role_memberships_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_role_memberships_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_role_memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_alerts: {
        Row: {
          categories: string[] | null
          cities: string[] | null
          is_on: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          categories?: string[] | null
          cities?: string[] | null
          is_on?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          categories?: string[] | null
          cities?: string[] | null
          is_on?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_alerts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "vendor_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      vendor_leads: {
        Row: {
          callback_window: string | null
          created_at: string
          event_id: string
          id: string
          idempotency_key: string | null
          lead_type: Database["public"]["Enums"]["lead_type"]
          message: string | null
          organizer_id: string | null
          source: string
          status: Database["public"]["Enums"]["lead_status"]
          updated_at: string
          vendor_reply: string | null
          vendor_user_id: string
          waitlisted: boolean
          wants_help: boolean
        }
        ComputedFields: never
        Insert: {
          callback_window?: string | null
          created_at?: string
          event_id: string
          id?: string
          idempotency_key?: string | null
          lead_type: Database["public"]["Enums"]["lead_type"]
          message?: string | null
          organizer_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
          vendor_reply?: string | null
          vendor_user_id: string
          waitlisted?: boolean
          wants_help?: boolean
        }
        Update: {
          callback_window?: string | null
          created_at?: string
          event_id?: string
          id?: string
          idempotency_key?: string | null
          lead_type?: Database["public"]["Enums"]["lead_type"]
          message?: string | null
          organizer_id?: string | null
          source?: string
          status?: Database["public"]["Enums"]["lead_status"]
          updated_at?: string
          vendor_reply?: string | null
          vendor_user_id?: string
          waitlisted?: boolean
          wants_help?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "vendor_leads_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_leads_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_leads_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendor_muted_organizers: {
        Row: {
          created_at: string
          organizer_id: string
          vendor_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organizer_id: string
          vendor_user_id: string
        }
        Update: {
          created_at?: string
          organizer_id?: string
          vendor_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_muted_organizers_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "organizer_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_muted_organizers_vendor_user_id_fkey"
            columns: ["vendor_user_id"]
            isOneToOne: false
            referencedRelation: "vendor_profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      vendor_profiles: {
        Row: {
          business_name: string
          category: string | null
          city: string | null
          contact_phone: string | null
          cover_path: string | null
          created_at: string
          description: string | null
          fssai_number: string | null
          gallery: string[]
          geo_city_id: number | null
          handle: string | null
          instagram: string | null
          is_public: boolean
          logo_path: string | null
          needs_power: boolean
          needs_table: boolean
          open_to_invites: boolean
          price_range: string | null
          stall_size: string | null
          tagline: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          business_name: string
          category?: string | null
          city?: string | null
          contact_phone?: string | null
          cover_path?: string | null
          created_at?: string
          description?: string | null
          fssai_number?: string | null
          gallery?: string[]
          geo_city_id?: number | null
          handle?: string | null
          instagram?: string | null
          is_public?: boolean
          logo_path?: string | null
          needs_power?: boolean
          needs_table?: boolean
          open_to_invites?: boolean
          price_range?: string | null
          stall_size?: string | null
          tagline?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          business_name?: string
          category?: string | null
          city?: string | null
          contact_phone?: string | null
          cover_path?: string | null
          created_at?: string
          description?: string | null
          fssai_number?: string | null
          gallery?: string[]
          geo_city_id?: number | null
          handle?: string | null
          instagram?: string | null
          is_public?: boolean
          logo_path?: string | null
          needs_power?: boolean
          needs_table?: boolean
          open_to_invites?: boolean
          price_range?: string | null
          stall_size?: string | null
          tagline?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vendor_profiles_geo_city_id_fkey"
            columns: ["geo_city_id"]
            isOneToOne: false
            referencedRelation: "geo_cities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_legal: {
        Args: { p_age_confirmed: boolean; p_version: string }
        Returns: undefined
      }
      add_assistance_internal_note: {
        Args: { p_body: string; p_request: string }
        Returns: string
      }
      admin_activate_subscription: {
        Args: { p_note: string; p_organizer: string; p_plan: string }
        Returns: string
      }
      admin_add_sales_note: {
        Args: { p_body: string; p_lead: string }
        Returns: undefined
      }
      admin_add_ticket_note: {
        Args: { p_body: string; p_reply?: boolean; p_ticket: string }
        Returns: undefined
      }
      admin_brand_census: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_create_claim_invite: {
        Args: {
          p_channel?: string
          p_contact_email?: string
          p_contact_name?: string
          p_event: string
          p_note?: string
        }
        Returns: string
      }
      admin_customer: { Args: { p_user: string }; Returns: Json }
      admin_desk_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_edit_invite: {
        Args: {
          p_body: string
          p_id: string
          p_kind: string
          p_subject: string
        }
        Returns: undefined
      }
      admin_find_customers: {
        Args: { p_q: string }
        Returns: {
          created_at: string
          email: string
          email_confirmed: boolean
          full_name: string
          last_sign_in_at: string
          organizer_name: string
          phone: string
          roles: string[]
          user_id: string
          vendor_business: string
        }[]
      }
      admin_link_team_login: {
        Args: { p_admin?: boolean; p_email: string; p_id: string }
        Returns: undefined
      }
      admin_listing_vendors: {
        Args: { p_event: string }
        Returns: {
          business_name: string
          category: string
          city: string
          created_at: string
          handle: string
          lead_id: string
          note: string
          phone: string
          status: string
          wants_help: boolean
        }[]
      }
      admin_load_geo: {
        Args: { p_kind: string; p_rows: Json }
        Returns: number
      }
      admin_outreach_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          channel: string
          city: string
          contact_email: string
          contact_name: string
          event_id: string
          external_url: string
          interested: number
          invite_created_at: string
          invite_id: string
          invite_status: string
          invites: number
          listing_only: boolean
          slug: string
          starts_at: string
          title: string
          wants_help: number
        }[]
      }
      admin_partner_census: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_phone_login_lookup: { Args: { p_phone: string }; Returns: Json }
      admin_prepare_event: { Args: { p: Json }; Returns: string }
      admin_prepared_events: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          city: string
          claimed: boolean
          contact_name: string
          event_id: string
          invite_created_at: string
          invite_status: string
          organizer_name: string
          slug: string
          stalls: number
          starts_at: string
          status: string
          title: string
          updated_at: string
        }[]
      }
      admin_publish_plan: {
        Args: { p_id: string; p_publish: boolean }
        Returns: undefined
      }
      admin_record_account_action: {
        Args: {
          p_action: string
          p_detail?: string
          p_email: string
          p_user?: string
        }
        Returns: undefined
      }
      admin_relink_geo: { Args: Record<PropertyKey, never>; Returns: number }
      admin_review_plan_payment: {
        Args: { p_approve: boolean; p_note?: string; p_order: string }
        Returns: undefined
      }
      admin_revoke_team_admin: { Args: { p_id: string }; Returns: undefined }
      admin_save_community_group: { Args: { p: Json }; Returns: string }
      admin_save_sales_lead: {
        Args: { p: Json; p_id?: string }
        Returns: string
      }
      admin_save_team_member: {
        Args: { p: Json }
        Returns: {
          created_at: string
          created_by: string | null
          emergency_contact: string | null
          employee_code: string
          ends_on: string | null
          full_name: string
          id: string
          joined_on: string
          notes: string | null
          phone: string | null
          photo_path: string | null
          role_code: string
          status: string
          title: string | null
          updated_at: string
          user_id: string | null
          work_email: string | null
        }
        SetofOptions: {
          from: "*"
          to: "team_members"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_save_ticket: { Args: { p: Json; p_id?: string }; Returns: string }
      admin_set_brand_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      admin_set_invite_status: {
        Args: { p_invite: string; p_status: string }
        Returns: undefined
      }
      admin_set_organizer_status: {
        Args: {
          p_organizer: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["organizer_status"]
        }
        Returns: undefined
      }
      admin_set_original: {
        Args: { p_event: string; p_on: boolean }
        Returns: undefined
      }
      admin_set_partner_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      admin_set_setting: {
        Args: { p_key: string; p_value: Json }
        Returns: undefined
      }
      admin_set_subscription_status: {
        Args: {
          p_reason: string
          p_status: Database["public"]["Enums"]["subscription_status"]
          p_subscription: string
        }
        Returns: undefined
      }
      admin_team: {
        Args: Record<PropertyKey, never>
        Returns: {
          emergency_contact: string
          employee_code: string
          ends_on: string
          full_name: string
          id: string
          is_admin: boolean
          joined_on: string
          login_email: string
          notes: string
          phone: string
          photo_path: string
          role_code: string
          status: string
          title: string
          user_id: string
          work_email: string
        }[]
      }
      admin_unlist_market: { Args: { p_event: string }; Returns: undefined }
      admin_unlisted_places: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          country: string
          records: number
          region: string
          source: string
        }[]
      }
      admin_update_customer: {
        Args: { p: Json; p_reason: string; p_user: string }
        Returns: undefined
      }
      admin_update_report: {
        Args: {
          p_note?: string
          p_report: string
          p_status: Database["public"]["Enums"]["report_status"]
        }
        Returns: undefined
      }
      admin_upsert_coupon: {
        Args: {
          p_amount_off: number
          p_code: string
          p_description: string
          p_ends_at: string
          p_first_purchase_only: boolean
          p_id: string
          p_is_active?: boolean
          p_max_redemptions: number
          p_percent_off: number
          p_plan_ids: string[]
          p_starts_at: string
        }
        Returns: string
      }
      admin_upsert_listed_market: { Args: { p: Json }; Returns: string }
      admin_upsert_plan: {
        Args: {
          p_description: string
          p_duration_days: number
          p_event_quota: number
          p_id: string
          p_is_active?: boolean
          p_name: string
          p_price: number
        }
        Returns: string
      }
      apply_as_organizer: {
        Args: {
          p_city?: string
          p_contact_email?: string
          p_contact_phone?: string
          p_display_name: string
          p_gst_number?: string
          p_legal_name?: string
        }
        Returns: string
      }
      assign_assistance: {
        Args: { p_request: string; p_staff_membership: string }
        Returns: undefined
      }
      become_vendor: {
        Args: {
          p_business_name: string
          p_category?: string
          p_city?: string
          p_contact_phone?: string
          p_description?: string
        }
        Returns: undefined
      }
      brand_pool: { Args: { p_city?: string }; Returns: Json }
      brand_profile: { Args: { p_handle: string }; Returns: Json }
      cancel_allocation: {
        Args: { p_allocation: string; p_reason: string }
        Returns: undefined
      }
      cancel_booking: {
        Args: { p_booking: string; p_reason: string }
        Returns: undefined
      }
      cancel_plan_order: { Args: { p_order: string }; Returns: undefined }
      cancel_rsvp: { Args: { p_event: string }; Returns: undefined }
      claim_event: { Args: { p_token: string }; Returns: string }
      claim_invite_decline: { Args: { p_token: string }; Returns: undefined }
      claim_invite_opt_out: { Args: { p_token: string }; Returns: undefined }
      claim_invite_watch: { Args: { p_token: string }; Returns: string }
      create_assistance_request: {
        Args: {
          p_attachment_path?: string
          p_category: string
          p_description: string
          p_event: string
          p_idempotency_key?: string
          p_urgency?: Database["public"]["Enums"]["assistance_urgency"]
        }
        Returns: string
      }
      create_event: { Args: { p: Json }; Returns: string }
      create_support_ticket: {
        Args: {
          p_event?: string
          p_message: string
          p_subject: string
          p_topic?: string
        }
        Returns: string
      }
      declare_event_compliance: {
        Args: { p_event: string }
        Returns: undefined
      }
      delete_my_account: { Args: { p_confirm: string }; Returns: undefined }
      discover_events: {
        Args: {
          p_category?: string
          p_cities?: string[]
          p_city?: string
          p_from?: string
          p_hosted?: boolean
          p_limit?: number
          p_offset?: number
          p_original?: boolean
          p_q?: string
          p_saved_only?: boolean
          p_sort?: string
          p_to?: string
        }
        Returns: {
          capacity: number
          category: string
          city: string
          cover_image_path: string
          ends_at: string
          id: string
          is_original: boolean
          is_saved: boolean
          listing_only: boolean
          min_price: number
          operating_mode: Database["public"]["Enums"]["event_mode"]
          organizer_name: string
          pricing_display: string
          published_at: string
          slug: string
          stalls_left: number
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          timezone: string
          title: string
          total_count: number
          venue_name: string
        }[]
      }
      event_seller: { Args: { p_event: string }; Returns: Json }
      expire_allocations: { Args: Record<PropertyKey, never>; Returns: number }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      find_vendors: {
        Args: {
          p_category?: string
          p_city?: string
          p_event?: string
          p_limit?: number
          p_offset?: number
          p_q?: string
        }
        Returns: {
          business_name: string
          busy: boolean
          category: string
          city: string
          cover_path: string
          food_licensed: boolean
          gallery: string[]
          handle: string
          invited: boolean
          logo_path: string
          needs_power: boolean
          price_range: string
          requested: boolean
          stats: Json
          tagline: string
          total_count: number
          user_id: string
        }[]
      }
      get_category_balance: {
        Args: { p_event: string }
        Returns: {
          category_id: string
          confirmed: number
          max_count: number
          name: string
          open_requests: number
          proposed: number
          target_count: number
          warning: string
        }[]
      }
      get_claim_invite: { Args: { p_token: string }; Returns: Json }
      get_legal_info: { Args: Record<PropertyKey, never>; Returns: Json }
      get_platform_payment: { Args: Record<PropertyKey, never>; Returns: Json }
      get_stall_availability: {
        Args: { p_event: string }
        Returns: {
          availability: string
          category_id: string
          category_name: string
          code: string
          description: string
          dimensions: string
          has_power: boolean
          marker_x: number
          marker_y: number
          price_amount: number
          stall_id: string
          zone: string
        }[]
      }
      invite_staff: {
        Args: {
          p_email: string
          p_event?: string
          p_label?: string
          p_permissions?: string[]
        }
        Returns: string
      }
      invite_vendors: {
        Args: {
          p_event: string
          p_message?: string
          p_stall?: string
          p_vendors: string[]
        }
        Returns: Json
      }
      listing_contact_request: {
        Args: {
          p_contact: string
          p_event: string
          p_kind: string
          p_note?: string
        }
        Returns: undefined
      }
      listing_status: { Args: { p_event: string }; Returns: Json }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      meetup_status: { Args: { p_event: string }; Returns: Json }
      mute_organizer: {
        Args: { p_mute: boolean; p_organizer: string }
        Returns: undefined
      }
      my_legal_status: { Args: Record<PropertyKey, never>; Returns: Json }
      my_workspaces: { Args: Record<PropertyKey, never>; Returns: Json }
      order_plan: {
        Args: { p_coupon?: string; p_plan: string }
        Returns: string
      }
      post_assistance_message: {
        Args: { p_body: string; p_request: string }
        Returns: string
      }
      propose_allocation: {
        Args: {
          p_message?: string
          p_price?: number
          p_request: string
          p_stall: string
        }
        Returns: string
      }
      provision_admin: { Args: { p_user: string }; Returns: undefined }
      public_event_cities: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: string
          event_count: number
        }[]
      }
      public_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          description: string
          duration_days: number
          event_quota: number
          id: string
          name: string
          price_amount: number
        }[]
      }
      publish_event: { Args: { p_event: string }; Returns: undefined }
      quote_plan: { Args: { p_coupon?: string; p_plan: string }; Returns: Json }
      record_listing_view: { Args: { p_event: string }; Returns: undefined }
      reply_support_ticket: {
        Args: { p_body: string; p_ticket: string }
        Returns: undefined
      }
      respond_to_allocation: {
        Args: { p_accept: boolean; p_allocation: string }
        Returns: string
      }
      respond_vendor_invite: {
        Args: { p_accept: boolean; p_invite: string; p_notes?: string }
        Returns: string
      }
      review_booking_request: {
        Args: {
          p_action: Database["public"]["Enums"]["request_status"]
          p_reason?: string
          p_request: string
        }
        Returns: undefined
      }
      review_payment: {
        Args: {
          p_decision: Database["public"]["Enums"]["payment_status"]
          p_evidence: string
          p_reason?: string
        }
        Returns: undefined
      }
      revoke_staff: { Args: { p_membership: string }; Returns: undefined }
      rsvp_meetup: {
        Args: { p_event: string; p_note?: string }
        Returns: string
      }
      save_brand_profile: { Args: { p: Json }; Returns: string }
      send_meetup_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      set_assistance_status: {
        Args: {
          p_request: string
          p_status: Database["public"]["Enums"]["assistance_status"]
        }
        Returns: undefined
      }
      set_event_cancellation_policy: {
        Args: { p_event: string; p_policy: string }
        Returns: undefined
      }
      set_event_capacity: {
        Args: { p_capacity: number; p_event: string }
        Returns: undefined
      }
      set_event_status: {
        Args: {
          p_event: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["event_status"]
        }
        Returns: undefined
      }
      set_vendor_alerts: {
        Args: { p_categories?: string[]; p_cities?: string[]; p_on: boolean }
        Returns: undefined
      }
      submit_booking_request: {
        Args: {
          p_category?: string
          p_event: string
          p_idempotency_key?: string
          p_needs_power?: boolean
          p_notes?: string
          p_preferred_stall?: string
          p_source?: string
          p_space_needs?: string
        }
        Returns: string
      }
      submit_lead: {
        Args: {
          p_callback_window?: string
          p_event: string
          p_idempotency_key?: string
          p_message?: string
          p_source?: string
          p_type: Database["public"]["Enums"]["lead_type"]
        }
        Returns: string
      }
      submit_payment_evidence: {
        Args: {
          p_amount?: number
          p_booking: string
          p_reference: string
          p_storage_path?: string
        }
        Returns: string
      }
      submit_plan_payment: {
        Args: { p_order: string; p_proof_path?: string; p_reference: string }
        Returns: undefined
      }
      submit_report: {
        Args: {
          p_contact?: string
          p_event: string
          p_kind: string
          p_message: string
          p_name?: string
          p_reason: string
        }
        Returns: string
      }
      update_event: { Args: { p: Json; p_event: string }; Returns: undefined }
      update_lead: {
        Args: {
          p_internal_note?: string
          p_lead: string
          p_status?: Database["public"]["Enums"]["lead_status"]
          p_vendor_reply?: string
        }
        Returns: undefined
      }
      vendor_update_request: {
        Args: { p_notes: string; p_request: string }
        Returns: undefined
      }
      verify_id: { Args: { p_code: string }; Returns: Json }
      want_stall: {
        Args: { p_event: string; p_help?: boolean; p_note?: string }
        Returns: string
      }
      withdraw_booking_request: {
        Args: { p_request: string }
        Returns: undefined
      }
      withdraw_stall_interest: { Args: { p_event: string }; Returns: undefined }
      withdraw_vendor_invite: { Args: { p_invite: string }; Returns: undefined }
    }
    Enums: {
      allocation_status:
        | "proposed"
        | "accepted"
        | "declined"
        | "expired"
        | "cancelled"
      assistance_status:
        | "new"
        | "acknowledged"
        | "assigned"
        | "in_progress"
        | "resolved"
        | "closed"
      assistance_urgency: "normal" | "urgent"
      booking_status:
        | "awaiting_payment"
        | "payment_submitted"
        | "confirmed"
        | "cancelled"
        | "expired"
      event_mode: "lead_generation" | "website_booking" | "combined"
      event_status:
        | "draft"
        | "published"
        | "registration_closed"
        | "ongoing"
        | "completed"
        | "cancelled"
        | "archived"
      lead_status:
        | "new"
        | "contacted"
        | "follow_up_required"
        | "converted"
        | "not_proceeding"
        | "closed"
      lead_type: "enquiry" | "callback" | "rsvp" | "interest"
      membership_role: "vendor" | "organizer" | "admin"
      membership_status:
        | "pending"
        | "active"
        | "rejected"
        | "suspended"
        | "revoked"
      organizer_status: "pending" | "approved" | "rejected" | "suspended"
      payment_status:
        | "submitted"
        | "verified"
        | "rejected"
        | "resubmission_requested"
      plan_order_status:
        | "awaiting_payment"
        | "payment_submitted"
        | "active"
        | "rejected"
        | "cancelled"
      report_status: "open" | "acknowledged" | "resolved" | "dismissed"
      request_status:
        | "requested"
        | "under_review"
        | "more_info_required"
        | "approved"
        | "rejected"
        | "withdrawn"
        | "expired"
      stall_base_status: "available" | "unavailable"
      stall_presentation: "individual_records" | "layout_with_list"
      subscription_status:
        | "pending_payment"
        | "active"
        | "expired"
        | "suspended"
        | "cancelled"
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
      allocation_status: [
        "proposed",
        "accepted",
        "declined",
        "expired",
        "cancelled",
      ],
      assistance_status: [
        "new",
        "acknowledged",
        "assigned",
        "in_progress",
        "resolved",
        "closed",
      ],
      assistance_urgency: ["normal", "urgent"],
      booking_status: [
        "awaiting_payment",
        "payment_submitted",
        "confirmed",
        "cancelled",
        "expired",
      ],
      event_mode: ["lead_generation", "website_booking", "combined"],
      event_status: [
        "draft",
        "published",
        "registration_closed",
        "ongoing",
        "completed",
        "cancelled",
        "archived",
      ],
      lead_status: [
        "new",
        "contacted",
        "follow_up_required",
        "converted",
        "not_proceeding",
        "closed",
      ],
      lead_type: ["enquiry", "callback", "rsvp", "interest"],
      membership_role: ["vendor", "organizer", "admin"],
      membership_status: [
        "pending",
        "active",
        "rejected",
        "suspended",
        "revoked",
      ],
      organizer_status: ["pending", "approved", "rejected", "suspended"],
      payment_status: [
        "submitted",
        "verified",
        "rejected",
        "resubmission_requested",
      ],
      plan_order_status: [
        "awaiting_payment",
        "payment_submitted",
        "active",
        "rejected",
        "cancelled",
      ],
      report_status: ["open", "acknowledged", "resolved", "dismissed"],
      request_status: [
        "requested",
        "under_review",
        "more_info_required",
        "approved",
        "rejected",
        "withdrawn",
        "expired",
      ],
      stall_base_status: ["available", "unavailable"],
      stall_presentation: ["individual_records", "layout_with_list"],
      subscription_status: [
        "pending_payment",
        "active",
        "expired",
        "suspended",
        "cancelled",
      ],
    },
  },
} as const

