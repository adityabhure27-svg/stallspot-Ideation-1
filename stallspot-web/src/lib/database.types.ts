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
        Relationships: []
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
      events: {
        Row: {
          allow_callback: boolean
          allow_enquiry: boolean
          booking_requires_approval: boolean
          cancellation_policy: string | null
          capacity: number | null
          category: string
          city: string | null
          compliance_declared_at: string | null
          compliance_declared_by: string | null
          country: string
          cover_image_path: string | null
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          geo_city_id: number | null
          geo_state_id: number | null
          id: string
          is_original: boolean
          listing_only: boolean
          external_url: string | null
          cover_credit: string | null
          booking_info: string | null
          listed_from: string | null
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
          booking_requires_approval?: boolean
          cancellation_policy?: string | null
          capacity?: number | null
          category?: string
          city?: string | null
          compliance_declared_at?: string | null
          compliance_declared_by?: string | null
          country?: string
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          geo_city_id?: number | null
          geo_state_id?: number | null
          id?: string
          is_original?: boolean
          listing_only?: boolean
          external_url?: string | null
          cover_credit?: string | null
          booking_info?: string | null
          listed_from?: string | null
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
          booking_requires_approval?: boolean
          cancellation_policy?: string | null
          capacity?: number | null
          category?: string
          city?: string | null
          compliance_declared_at?: string | null
          compliance_declared_by?: string | null
          country?: string
          cover_image_path?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          geo_city_id?: number | null
          geo_state_id?: number | null
          id?: string
          is_original?: boolean
          listing_only?: boolean
          external_url?: string | null
          cover_credit?: string | null
          booking_info?: string | null
          listed_from?: string | null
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
          staff_code: string
          created_at: string
          created_by: string | null
          display_label: string | null
          event_id: string | null
          id: string
          organizer_id: string
          permissions: string[]
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          staff_code?: string
          created_at?: string
          created_by?: string | null
          display_label?: string | null
          event_id?: string | null
          id?: string
          organizer_id: string
          permissions?: string[]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          staff_code?: string
          created_at?: string
          created_by?: string | null
          display_label?: string | null
          event_id?: string | null
          id?: string
          organizer_id?: string
          permissions?: string[]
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
          wants_help: boolean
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
        }
        ComputedFields: never
        Insert: {
          callback_window?: string | null
          wants_help?: boolean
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
        }
        Update: {
          callback_window?: string | null
          wants_help?: boolean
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
      team_members: {
        Row: {
          id: string
          employee_code: string
          role_code: string
          full_name: string
          title: string | null
          work_email: string | null
          phone: string | null
          emergency_contact: string | null
          joined_on: string
          ends_on: string | null
          status: string
          user_id: string | null
          photo_path: string | null
          notes: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          employee_code?: string
          role_code?: string
          full_name?: string
          title?: string | null
          work_email?: string | null
          phone?: string | null
          emergency_contact?: string | null
          joined_on?: string
          ends_on?: string | null
          status?: string
          user_id?: string | null
          photo_path?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          employee_code?: string
          role_code?: string
          full_name?: string
          title?: string | null
          work_email?: string | null
          phone?: string | null
          emergency_contact?: string | null
          joined_on?: string
          ends_on?: string | null
          status?: string
          user_id?: string | null
          photo_path?: string | null
          notes?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      brand_prospects: {
        Row: { id: string; buzz_id: string | null; name: string; city: string | null; category: string | null; instagram: string | null; website: string | null; email: string | null; phone: string | null; seen_at: string | null; contact_source: string | null; status: string; invite_subject: string | null; invite_body: string | null; invite_edited_at: string | null; joined_user: string | null; first_seen: string; last_checked: string | null; stage: string; created_at: string; updated_at: string }
        Insert: { id?: string; buzz_id?: string | null; name: string; city?: string | null; category?: string | null; instagram?: string | null; website?: string | null; email?: string | null; phone?: string | null; seen_at?: string | null; contact_source?: string | null; status?: string; invite_subject?: string | null; invite_body?: string | null; joined_user?: string | null; first_seen?: string; last_checked?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; buzz_id?: string | null; name?: string; city?: string | null; category?: string | null; instagram?: string | null; website?: string | null; email?: string | null; phone?: string | null; seen_at?: string | null; contact_source?: string | null; status?: string; invite_subject?: string | null; invite_body?: string | null; joined_user?: string | null; first_seen?: string; last_checked?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      census_sources: {
        Row: { url: string; topic: string; city: string | null; found: number; first_read: string; last_read: string }
        Insert: { url: string; topic: string; city?: string | null; found?: number; first_read?: string; last_read?: string }
        Update: { url?: string; topic?: string; city?: string | null; found?: number; first_read?: string; last_read?: string }
        Relationships: []
      }
      partner_prospects: {
        Row: { id: string; buzz_ref: string | null; kind: string; name: string; city: string | null; what: string | null; instagram: string | null; website: string | null; email: string | null; phone: string | null; contact_source: string | null; status: string; invite_subject: string | null; invite_body: string | null; invite_edited_at: string | null; joined_org: string | null; first_seen: string; last_checked: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; buzz_ref?: string | null; kind: string; name: string; city?: string | null; what?: string | null; instagram?: string | null; website?: string | null; email?: string | null; phone?: string | null; contact_source?: string | null; status?: string; invite_subject?: string | null; invite_body?: string | null; invite_edited_at?: string | null; joined_org?: string | null; first_seen?: string; last_checked?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; buzz_ref?: string | null; kind?: string; name?: string; city?: string | null; what?: string | null; instagram?: string | null; website?: string | null; email?: string | null; phone?: string | null; contact_source?: string | null; status?: string; invite_subject?: string | null; invite_body?: string | null; invite_edited_at?: string | null; joined_org?: string | null; first_seen?: string; last_checked?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      event_vendor_invites: {
        Row: { id: string; event_id: string; organizer_id: string; vendor_user_id: string; stall_id: string | null; message: string | null; status: string; request_id: string | null; expires_at: string; created_by: string | null; responded_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; event_id: string; organizer_id: string; vendor_user_id: string; stall_id?: string | null; message?: string | null; status?: string; request_id?: string | null; expires_at?: string; created_by?: string | null; responded_at?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; event_id?: string; organizer_id?: string; vendor_user_id?: string; stall_id?: string | null; message?: string | null; status?: string; request_id?: string | null; expires_at?: string; created_by?: string | null; responded_at?: string | null; created_at?: string; updated_at?: string }
        Relationships: []
      }
      vendor_muted_organizers: {
        Row: { vendor_user_id: string; organizer_id: string; created_at: string }
        Insert: { vendor_user_id: string; organizer_id: string; created_at?: string }
        Update: { vendor_user_id?: string; organizer_id?: string; created_at?: string }
        Relationships: []
      }
      vendor_profiles: {
        Row: {
          business_name: string
          category: string | null
          city: string | null
          contact_phone: string | null
          created_at: string
          description: string | null
          fssai_number: string | null
          geo_city_id: number | null
          instagram: string | null
          updated_at: string
          user_id: string
          website: string | null
          handle: string | null
          tagline: string | null
          logo_path: string | null
          cover_path: string | null
          gallery: string[]
          price_range: string | null
          stall_size: string | null
          needs_power: boolean
          needs_table: boolean
          open_to_invites: boolean
          is_public: boolean
        }
        ComputedFields: never
        Insert: {
          business_name: string
          category?: string | null
          city?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          fssai_number?: string | null
          geo_city_id?: number | null
          instagram?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
          handle?: string | null
          tagline?: string | null
          logo_path?: string | null
          cover_path?: string | null
          gallery?: string[]
          price_range?: string | null
          stall_size?: string | null
          needs_power?: boolean
          needs_table?: boolean
          open_to_invites?: boolean
          is_public?: boolean
        }
        Update: {
          business_name?: string
          category?: string | null
          city?: string | null
          contact_phone?: string | null
          created_at?: string
          description?: string | null
          fssai_number?: string | null
          geo_city_id?: number | null
          instagram?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
          handle?: string | null
          tagline?: string | null
          logo_path?: string | null
          cover_path?: string | null
          gallery?: string[]
          price_range?: string | null
          stall_size?: string | null
          needs_power?: boolean
          needs_table?: boolean
          open_to_invites?: boolean
          is_public?: boolean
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
      admin_load_geo: {
        Args: { p_kind: string; p_rows: Json }
        Returns: number
      }
      admin_publish_plan: {
        Args: { p_id: string; p_publish: boolean }
        Returns: undefined
      }
      admin_relink_geo: { Args: Record<PropertyKey, never>; Returns: number }
      admin_review_plan_payment: {
        Args: { p_approve: boolean; p_note?: string; p_order: string }
        Returns: undefined
      }
      admin_save_community_group: { Args: { p: Json }; Returns: string }
      admin_set_original: { Args: { p_event: string; p_on: boolean }; Returns: undefined }
      admin_set_organizer_status: {
        Args: {
          p_organizer: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["organizer_status"]
        }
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
      cancel_allocation: {
        Args: { p_allocation: string; p_reason: string }
        Returns: undefined
      }
      cancel_rsvp: { Args: { p_event: string }; Returns: undefined }
      cancel_booking: {
        Args: { p_booking: string; p_reason: string }
        Returns: undefined
      }
      cancel_plan_order: { Args: { p_order: string }; Returns: undefined }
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
      declare_event_compliance: {
        Args: { p_event: string }
        Returns: undefined
      }
      delete_my_account: { Args: { p_confirm: string }; Returns: undefined }
      admin_create_claim_invite: { Args: { p_event: string; p_contact_email?: string; p_contact_name?: string; p_channel?: string; p_note?: string }; Returns: string }
      admin_outreach_overview: {
        Args: Record<PropertyKey, never>
        Returns: { event_id: string; slug: string; title: string; city: string; starts_at: string; listing_only: boolean; external_url: string; interested: number; wants_help: number; invite_id: string; invite_status: string; contact_name: string; contact_email: string; channel: string; invite_created_at: string; invites: number }[]
      }
      admin_set_invite_status: { Args: { p_invite: string; p_status: string }; Returns: undefined }
      admin_unlist_market: { Args: { p_event: string }; Returns: undefined }
      admin_upsert_listed_market: { Args: { p: Json }; Returns: string }
      claim_event: { Args: { p_token: string }; Returns: string }
      claim_invite_opt_out: { Args: { p_token: string }; Returns: undefined }
      get_claim_invite: { Args: { p_token: string }; Returns: Json }
      listing_contact_request: { Args: { p_event: string; p_kind: string; p_contact: string; p_note?: string }; Returns: undefined }
      listing_status: { Args: { p_event: string }; Returns: Json }
      want_stall: { Args: { p_event: string; p_note?: string; p_help?: boolean }; Returns: string }
      withdraw_stall_interest: { Args: { p_event: string }; Returns: undefined }
      brand_pool: { Args: { p_city?: string }; Returns: Json }
      admin_team: { Args: Record<PropertyKey, never>; Returns: { id: string; employee_code: string; role_code: string; full_name: string; title: string | null; work_email: string | null; phone: string | null; emergency_contact: string | null; joined_on: string; ends_on: string | null; status: string; user_id: string | null; photo_path: string | null; notes: string | null; login_email: string | null; is_admin: boolean }[] }
      admin_save_team_member: { Args: { p: Json }; Returns: Database['public']['Tables']['team_members']['Row'] }
      admin_link_team_login: { Args: { p_id: string; p_email: string; p_admin?: boolean }; Returns: undefined }
      admin_revoke_team_admin: { Args: { p_id: string }; Returns: undefined }
      verify_id: { Args: { p_code: string }; Returns: Json }
      claim_invite_decline: { Args: { p_token: string }; Returns: undefined }
      claim_invite_watch: { Args: { p_token: string }; Returns: string }
      record_listing_view: { Args: { p_event: string }; Returns: undefined }
      admin_brand_census: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_set_brand_status: { Args: { p_id: string; p_status: string }; Returns: undefined }
      admin_set_partner_status: { Args: { p_id: string; p_status: string }; Returns: undefined }
      admin_edit_invite: { Args: { p_kind: string; p_id: string; p_subject?: string; p_body: string }; Returns: undefined }
      admin_partner_census: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_listing_vendors: { Args: { p_event: string }; Returns: { lead_id: string; business_name: string; category: string; city: string; phone: string; handle: string; wants_help: boolean; status: string; note: string; created_at: string }[] }
      brand_profile: { Args: { p_handle: string }; Returns: Json }
      find_vendors: { Args: { p_event?: string; p_q?: string; p_category?: string; p_city?: string; p_limit?: number; p_offset?: number }; Returns: Json }
      invite_vendors: { Args: { p_event: string; p_vendors: string[]; p_message?: string; p_stall?: string }; Returns: Json }
      mute_organizer: { Args: { p_organizer: string; p_mute: boolean }; Returns: undefined }
      respond_vendor_invite: { Args: { p_invite: string; p_accept: boolean; p_notes?: string }; Returns: string }
      save_brand_profile: { Args: { p: Json }; Returns: string }
      withdraw_vendor_invite: { Args: { p_invite: string }; Returns: undefined }
      discover_events: {
        Args: {
          p_category?: string
          p_city?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_original?: boolean
          p_q?: string
          p_saved_only?: boolean
          p_sort?: string
          p_to?: string
        }
        Returns: {
          category: string
          city: string
          cover_image_path: string
          ends_at: string
          capacity: number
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
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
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
      meetup_status: { Args: { p_event: string }; Returns: Json }
      publish_event: { Args: { p_event: string }; Returns: undefined }
      quote_plan: { Args: { p_coupon?: string; p_plan: string }; Returns: Json }
      respond_to_allocation: {
        Args: { p_accept: boolean; p_allocation: string }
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
      set_assistance_status: {
        Args: {
          p_request: string
          p_status: Database["public"]["Enums"]["assistance_status"]
        }
        Returns: undefined
      }
      rsvp_meetup: { Args: { p_event: string; p_note?: string }; Returns: string }
      send_meetup_reminders: { Args: Record<PropertyKey, never>; Returns: number }
      set_event_capacity: { Args: { p_capacity: number; p_event: string }; Returns: undefined }
      set_event_cancellation_policy: {
        Args: { p_event: string; p_policy: string }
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
      withdraw_booking_request: {
        Args: { p_request: string }
        Returns: undefined
      }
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
