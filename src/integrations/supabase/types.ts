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
          admin_id: string | null
          created_at: string
          details: Json
          id: number
          ip: string | null
          target: string | null
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          id?: number
          ip?: string | null
          target?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json
          id?: number
          ip?: string | null
          target?: string | null
        }
        Relationships: []
      }
      admin_devices: {
        Row: {
          created_at: string
          decided_at: string | null
          device_hash: string
          id: string
          info: Json
          ip: string | null
          last_seen: string
          status: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          device_hash: string
          id?: string
          info?: Json
          ip?: string | null
          last_seen?: string
          status?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          device_hash?: string
          id?: string
          info?: Json
          ip?: string | null
          last_seen?: string
          status?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_login_attempts: {
        Row: {
          created_at: string
          id: number
          ip: string | null
          ok: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: number
          ip?: string | null
          ok: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: number
          ip?: string | null
          ok?: boolean
          user_id?: string | null
        }
        Relationships: []
      }
      api_keys: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          last4: string
          prefix: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          last4: string
          prefix: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          last4?: string
          prefix?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      api_requests: {
        Row: {
          created_at: string
          id: number
          key_id: string
        }
        Insert: {
          created_at?: string
          id?: number
          key_id: string
        }
        Update: {
          created_at?: string
          id?: number
          key_id?: string
        }
        Relationships: []
      }
      auth_events: {
        Row: {
          created_at: string
          detail: string | null
          email: string | null
          id: string
          kind: string
          ok: boolean
        }
        Insert: {
          created_at?: string
          detail?: string | null
          email?: string | null
          id?: string
          kind: string
          ok: boolean
        }
        Update: {
          created_at?: string
          detail?: string | null
          email?: string | null
          id?: string
          kind?: string
          ok?: boolean
        }
        Relationships: []
      }
      auto_like_runs: {
        Row: {
          created_at: string
          delivered: number
          id: number
          note: string | null
          requested: number
          run_date: string
          source: string
          subscription_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          delivered?: number
          id?: number
          note?: string | null
          requested: number
          run_date: string
          source?: string
          subscription_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          delivered?: number
          id?: number
          note?: string | null
          requested?: number
          run_date?: string
          source?: string
          subscription_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_like_runs_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "auto_like_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      auto_like_subscriptions: {
        Row: {
          created_at: string
          days_left: number
          days_total: number
          id: string
          last_delivered: number
          last_run_date: string | null
          last_sent_at: string | null
          last_status: string
          likes_left: number
          likes_per_day: number
          likes_total: number
          merged_into: string | null
          nickname: string | null
          order_id: number | null
          order_price: number
          package_name: string
          player_uid: string
          remainder_at: string | null
          remainder_credit_done: boolean
          remainder_likes: number
          remainder_notified: boolean
          remainder_refund: number
          remainder_tg: string | null
          retried_on: string | null
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          days_left: number
          days_total: number
          id?: string
          last_delivered?: number
          last_run_date?: string | null
          last_sent_at?: string | null
          last_status?: string
          likes_left?: number
          likes_per_day?: number
          likes_total?: number
          merged_into?: string | null
          nickname?: string | null
          order_id?: number | null
          order_price?: number
          package_name?: string
          player_uid: string
          remainder_at?: string | null
          remainder_credit_done?: boolean
          remainder_likes?: number
          remainder_notified?: boolean
          remainder_refund?: number
          remainder_tg?: string | null
          retried_on?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days_left?: number
          days_total?: number
          id?: string
          last_delivered?: number
          last_run_date?: string | null
          last_sent_at?: string | null
          last_status?: string
          likes_left?: number
          likes_per_day?: number
          likes_total?: number
          merged_into?: string | null
          nickname?: string | null
          order_id?: number | null
          order_price?: number
          package_name?: string
          player_uid?: string
          remainder_at?: string | null
          remainder_credit_done?: boolean
          remainder_likes?: number
          remainder_notified?: boolean
          remainder_refund?: number
          remainder_tg?: string | null
          retried_on?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auto_like_subscriptions_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "auto_like_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auto_like_subscriptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      autolike_day_refund_claims: {
        Row: {
          amount: number
          created_at: string
          day: string
          missed: number
          subscription_id: string
          uid: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          day: string
          missed: number
          subscription_id: string
          uid: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          day?: string
          missed?: number
          subscription_id?: string
          uid?: string
          user_id?: string
        }
        Relationships: []
      }
      banned_devices: {
        Row: {
          created_at: string
          device_id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          device_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          active: boolean
          category_id: string | null
          id: string
          image_url: string | null
          link_url: string | null
          sort: number
          subtitle: string
          title: string
        }
        Insert: {
          active?: boolean
          category_id?: string | null
          id?: string
          image_url?: string | null
          link_url?: string | null
          sort?: number
          subtitle?: string
          title: string
        }
        Update: {
          active?: boolean
          category_id?: string | null
          id?: string
          image_url?: string | null
          link_url?: string | null
          sort?: number
          subtitle?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "banners_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          active: boolean
          artwork: string
          description: string
          fulfillment: string
          id: string
          image_url: string | null
          name: string
          slug: string
          sort: number
        }
        Insert: {
          active?: boolean
          artwork?: string
          description?: string
          fulfillment?: string
          id?: string
          image_url?: string | null
          name: string
          slug: string
          sort?: number
        }
        Update: {
          active?: boolean
          artwork?: string
          description?: string
          fulfillment?: string
          id?: string
          image_url?: string | null
          name?: string
          slug?: string
          sort?: number
        }
        Relationships: []
      }
      chat_connections: {
        Row: {
          addressee: string
          created_at: string
          id: string
          last_at: string
          requester: string
          status: string
          updated_at: string
        }
        Insert: {
          addressee: string
          created_at?: string
          id?: string
          last_at?: string
          requester: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee?: string
          created_at?: string
          id?: string
          last_at?: string
          requester?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      credit_accounts: {
        Row: {
          created_at: string
          enabled: boolean
          note: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          note?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          note?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          admin_id: string | null
          amount: number
          balance_after: number | null
          created_at: string
          id: number
          kind: string
          note: string
          user_id: string
        }
        Insert: {
          admin_id?: string | null
          amount: number
          balance_after?: number | null
          created_at?: string
          id?: never
          kind: string
          note?: string
          user_id: string
        }
        Update: {
          admin_id?: string | null
          amount?: number
          balance_after?: number | null
          created_at?: string
          id?: never
          kind?: string
          note?: string
          user_id?: string
        }
        Relationships: []
      }
      deposit_coupon_redemptions: {
        Row: {
          bonus: number
          coupon_id: string
          created_at: string
          deposit: number
          id: number
          intent_id: string | null
          user_id: string
        }
        Insert: {
          bonus: number
          coupon_id: string
          created_at?: string
          deposit: number
          id?: number
          intent_id?: string | null
          user_id: string
        }
        Update: {
          bonus?: number
          coupon_id?: string
          created_at?: string
          deposit?: number
          id?: number
          intent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deposit_coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "deposit_coupons"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_coupons: {
        Row: {
          active: boolean
          balance_target: string
          bonus_type: string
          bonus_value: number
          code: string
          created_at: string
          expires_at: string | null
          id: string
          is_public: boolean
          max_bonus: number | null
          max_uses: number | null
          min_deposit: number
          per_user: number
          title: string
          total_given: number
          used_count: number
        }
        Insert: {
          active?: boolean
          balance_target?: string
          bonus_type?: string
          bonus_value: number
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_public?: boolean
          max_bonus?: number | null
          max_uses?: number | null
          min_deposit?: number
          per_user?: number
          title?: string
          total_given?: number
          used_count?: number
        }
        Update: {
          active?: boolean
          balance_target?: string
          bonus_type?: string
          bonus_value?: number
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          is_public?: boolean
          max_bonus?: number | null
          max_uses?: number | null
          min_deposit?: number
          per_user?: number
          title?: string
          total_given?: number
          used_count?: number
        }
        Relationships: []
      }
      deposits: {
        Row: {
          amount: number
          created_at: string
          id: number
          method: string
          status: string
          trx_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: never
          method: string
          status?: string
          trx_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: never
          method?: string
          status?: string
          trx_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          body: string
          connection_id: string
          created_at: string
          id: number
          sender: string
        }
        Insert: {
          body: string
          connection_id: string
          created_at?: string
          id?: number
          sender: string
        }
        Update: {
          body?: string
          connection_id?: string
          created_at?: string
          id?: number
          sender?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "chat_connections"
            referencedColumns: ["id"]
          },
        ]
      }
      email_otp_codes: {
        Row: {
          attempts: number
          code_hash: string
          created_at: string
          email: string
          expires_at: string
          id: string
          used_at: string | null
        }
        Insert: {
          attempts?: number
          code_hash: string
          created_at?: string
          email: string
          expires_at: string
          id?: string
          used_at?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: []
      }
      glory_orders: {
        Row: {
          code: string | null
          created_at: string
          credits: number
          delivered_credits: number
          id: string
          note: string
          paid: number
          price: number
          refunded: number
          request_key: string
          status: string
          telegram_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          code?: string | null
          created_at?: string
          credits: number
          delivered_credits?: number
          id?: string
          note?: string
          paid?: number
          price: number
          refunded?: number
          request_key: string
          status?: string
          telegram_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          code?: string | null
          created_at?: string
          credits?: number
          delivered_credits?: number
          id?: string
          note?: string
          paid?: number
          price?: number
          refunded?: number
          request_key?: string
          status?: string
          telegram_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      home_items: {
        Row: {
          accent: string
          active: boolean
          badge: string
          created_at: string
          id: string
          image_url: string | null
          link_type: string
          link_value: string
          section_id: string
          sort: number
          subtitle: string
          title: string
        }
        Insert: {
          accent?: string
          active?: boolean
          badge?: string
          created_at?: string
          id?: string
          image_url?: string | null
          link_type?: string
          link_value?: string
          section_id: string
          sort?: number
          subtitle?: string
          title: string
        }
        Update: {
          accent?: string
          active?: boolean
          badge?: string
          created_at?: string
          id?: string
          image_url?: string | null
          link_type?: string
          link_value?: string
          section_id?: string
          sort?: number
          subtitle?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "home_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      home_sections: {
        Row: {
          active: boolean
          created_at: string
          id: string
          sort: number
          subtitle: string
          title: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          id?: string
          sort?: number
          subtitle?: string
          title: string
        }
        Update: {
          active?: boolean
          created_at?: string
          id?: string
          sort?: number
          subtitle?: string
          title?: string
        }
        Relationships: []
      }
      job_locks: {
        Row: {
          locked_until: string
          name: string
        }
        Insert: {
          locked_until: string
          name: string
        }
        Update: {
          locked_until?: string
          name?: string
        }
        Relationships: []
      }
      like_api_state: {
        Row: {
          active_index: number
          active_job: string | null
          active_pair: number
          dispatcher_at: string | null
          dispatcher_owner: string | null
          id: number
          last_batch_day: string | null
          next_member: number
          next_slot_at: string
          rotation_day: string | null
        }
        Insert: {
          active_index?: number
          active_job?: string | null
          active_pair?: number
          dispatcher_at?: string | null
          dispatcher_owner?: string | null
          id?: number
          last_batch_day?: string | null
          next_member?: number
          next_slot_at?: string
          rotation_day?: string | null
        }
        Update: {
          active_index?: number
          active_job?: string | null
          active_pair?: number
          dispatcher_at?: string | null
          dispatcher_owner?: string | null
          id?: number
          last_batch_day?: string | null
          next_member?: number
          next_slot_at?: string
          rotation_day?: string | null
        }
        Relationships: []
      }
      like_apis: {
        Row: {
          active: boolean
          consecutive_fails: number
          cooldown_until: string | null
          created_at: string
          daily_limit: number | null
          delivered_today: number
          fail_count: number
          id: string
          last_error: string | null
          last_used_at: string | null
          name: string
          preferred: boolean
          queue_position: number | null
          quota_mode: string
          success_count: number
          url: string
          used_today: number
          used_total: number
        }
        Insert: {
          active?: boolean
          consecutive_fails?: number
          cooldown_until?: string | null
          created_at?: string
          daily_limit?: number | null
          delivered_today?: number
          fail_count?: number
          id?: string
          last_error?: string | null
          last_used_at?: string | null
          name: string
          preferred?: boolean
          queue_position?: number | null
          quota_mode?: string
          success_count?: number
          url: string
          used_today?: number
          used_total?: number
        }
        Update: {
          active?: boolean
          consecutive_fails?: number
          cooldown_until?: string | null
          created_at?: string
          daily_limit?: number | null
          delivered_today?: number
          fail_count?: number
          id?: string
          last_error?: string | null
          last_used_at?: string | null
          name?: string
          preferred?: boolean
          queue_position?: number | null
          quota_mode?: string
          success_count?: number
          url?: string
          used_today?: number
          used_total?: number
        }
        Relationships: []
      }
      like_delivery_queue: {
        Row: {
          api_id: string | null
          attempt: number
          created_at: string
          delivery_key: string
          external_refund: number
          finished_at: string | null
          id: string
          kind: string
          order_id: number | null
          pair: number | null
          refund_done: boolean
          requested: number
          result: Json | null
          seq: number
          source: string
          started_at: string | null
          status: string
          subscription_id: string | null
          target_api: string | null
          telegram_id: string | null
          uid: string
        }
        Insert: {
          api_id?: string | null
          attempt?: number
          created_at?: string
          delivery_key: string
          external_refund?: number
          finished_at?: string | null
          id?: string
          kind: string
          order_id?: number | null
          pair?: number | null
          refund_done?: boolean
          requested: number
          result?: Json | null
          seq?: never
          source?: string
          started_at?: string | null
          status?: string
          subscription_id?: string | null
          target_api?: string | null
          telegram_id?: string | null
          uid: string
        }
        Update: {
          api_id?: string | null
          attempt?: number
          created_at?: string
          delivery_key?: string
          external_refund?: number
          finished_at?: string | null
          id?: string
          kind?: string
          order_id?: number | null
          pair?: number | null
          refund_done?: boolean
          requested?: number
          result?: Json | null
          seq?: never
          source?: string
          started_at?: string | null
          status?: string
          subscription_id?: string | null
          target_api?: string | null
          telegram_id?: string | null
          uid?: string
        }
        Relationships: [
          {
            foreignKeyName: "like_delivery_queue_api_id_fkey"
            columns: ["api_id"]
            isOneToOne: false
            referencedRelation: "like_apis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_delivery_queue_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_delivery_queue_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "auto_like_subscriptions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "like_delivery_queue_target_api_fkey"
            columns: ["target_api"]
            isOneToOne: false
            referencedRelation: "like_apis"
            referencedColumns: ["id"]
          },
        ]
      }
      live_visitors: {
        Row: {
          last_seen: string
          path: string
          user_id: string | null
          visitor_id: string
        }
        Insert: {
          last_seen?: string
          path?: string
          user_id?: string | null
          visitor_id: string
        }
        Update: {
          last_seen?: string
          path?: string
          user_id?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      order_deliveries: {
        Row: {
          code: string
          created_at: string
          id: string
          order_id: number
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          order_id: number
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          order_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          api_response: Json | null
          bonus_paid: number
          category_name: string | null
          created_at: string
          delivered_likes: number | null
          id: number
          likes: number
          nickname: string | null
          note: string | null
          package_name: string
          player_uid: string
          price: number
          product_id: string | null
          refunded_amount: number
          server_name: string
          source: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          api_response?: Json | null
          bonus_paid?: number
          category_name?: string | null
          created_at?: string
          delivered_likes?: number | null
          id?: never
          likes: number
          nickname?: string | null
          note?: string | null
          package_name: string
          player_uid: string
          price: number
          product_id?: string | null
          refunded_amount?: number
          server_name?: string
          source?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          api_response?: Json | null
          bonus_paid?: number
          category_name?: string | null
          created_at?: string
          delivered_likes?: number | null
          id?: never
          likes?: number
          nickname?: string | null
          note?: string | null
          package_name?: string
          player_uid?: string
          price?: number
          product_id?: string | null
          refunded_amount?: number
          server_name?: string
          source?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "packages"
            referencedColumns: ["id"]
          },
        ]
      }
      packages: {
        Row: {
          active: boolean
          category_id: string | null
          days: number
          delivery_code: string | null
          description: string
          id: string
          image_url: string | null
          kind: string
          likes: number
          name: string
          price: number
          sort: number
        }
        Insert: {
          active?: boolean
          category_id?: string | null
          days?: number
          delivery_code?: string | null
          description?: string
          id?: string
          image_url?: string | null
          kind?: string
          likes: number
          name: string
          price: number
          sort?: number
        }
        Update: {
          active?: boolean
          category_id?: string | null
          days?: number
          delivery_code?: string | null
          description?: string
          id?: string
          image_url?: string | null
          kind?: string
          likes?: number
          name?: string
          price?: number
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "packages_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_intents: {
        Row: {
          amount: number
          created_at: string
          gateway_info: Json | null
          id: string
          kind: string
          order_id: number | null
          paid_at: string | null
          payment_url: string | null
          snapshot: Json | null
          status: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          gateway_info?: Json | null
          id?: string
          kind: string
          order_id?: number | null
          paid_at?: string | null
          payment_url?: string | null
          snapshot?: Json | null
          status?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          gateway_info?: Json | null
          id?: string
          kind?: string
          order_id?: number | null
          paid_at?: string | null
          payment_url?: string | null
          snapshot?: Json | null
          status?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_intents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_changed_at: string | null
          avatar_url: string | null
          balance: number
          banned: boolean
          bonus_balance: number
          chat_id: string | null
          created_at: string
          display_name: string | null
          id: string
          language: string
          phone: string | null
          ref_code: string | null
          ref_earned: number
          referred_by: string | null
          setup_done: boolean
          support_pin: string
          telegram_id: string | null
          total_spend: number
        }
        Insert: {
          avatar_changed_at?: string | null
          avatar_url?: string | null
          balance?: number
          banned?: boolean
          bonus_balance?: number
          chat_id?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          language?: string
          phone?: string | null
          ref_code?: string | null
          ref_earned?: number
          referred_by?: string | null
          setup_done?: boolean
          support_pin?: string
          telegram_id?: string | null
          total_spend?: number
        }
        Update: {
          avatar_changed_at?: string | null
          avatar_url?: string | null
          balance?: number
          banned?: boolean
          bonus_balance?: number
          chat_id?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          language?: string
          phone?: string | null
          ref_code?: string | null
          ref_earned?: number
          referred_by?: string | null
          setup_done?: boolean
          support_pin?: string
          telegram_id?: string | null
          total_spend?: number
        }
        Relationships: []
      }
      referral_commissions: {
        Row: {
          amount: number
          buyer_id: string
          created_at: string
          credit_done: boolean
          credited_at: string | null
          deposit_id: number | null
          id: number
          order_id: number | null
          referrer_id: string
          telegram_id: string | null
        }
        Insert: {
          amount: number
          buyer_id: string
          created_at?: string
          credit_done?: boolean
          credited_at?: string | null
          deposit_id?: number | null
          id?: number
          order_id?: number | null
          referrer_id: string
          telegram_id?: string | null
        }
        Update: {
          amount?: number
          buyer_id?: string
          created_at?: string
          credit_done?: boolean
          credited_at?: string | null
          deposit_id?: number | null
          id?: number
          order_id?: number | null
          referrer_id?: string
          telegram_id?: string | null
        }
        Relationships: []
      }
      refund_events: {
        Row: {
          amount: number
          created_at: string
          detail: string | null
          id: number
          source: string
          stage: string
          uid: string | null
          user_id: string | null
        }
        Insert: {
          amount?: number
          created_at?: string
          detail?: string | null
          id?: number
          source: string
          stage: string
          uid?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          detail?: string | null
          id?: number
          source?: string
          stage?: string
          uid?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      security_alerts: {
        Row: {
          created_at: string
          details: Json
          id: number
          ip: string | null
          kind: string
          status: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          details?: Json
          id?: number
          ip?: string | null
          kind: string
          status?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: Json
          id?: number
          ip?: string | null
          kind?: string
          status?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      settings: {
        Row: {
          key: string
          value: Json
        }
        Insert: {
          key: string
          value: Json
        }
        Update: {
          key?: string
          value?: Json
        }
        Relationships: []
      }
      sms_config: {
        Row: {
          api_url: string
          id: number
          maintenance: boolean
          price: number
          reseller_price: number
          success_field: string
          updated_at: string
        }
        Insert: {
          api_url?: string
          id?: number
          maintenance?: boolean
          price?: number
          reseller_price?: number
          success_field?: string
          updated_at?: string
        }
        Update: {
          api_url?: string
          id?: number
          maintenance?: boolean
          price?: number
          reseller_price?: number
          success_field?: string
          updated_at?: string
        }
        Relationships: []
      }
      sms_messages: {
        Row: {
          created_at: string
          gateway_response: string | null
          id: string
          message: string
          number: string
          price: number
          request_key: string
          settled_at: string | null
          status: string
          telegram_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          gateway_response?: string | null
          id?: string
          message: string
          number: string
          price: number
          request_key: string
          settled_at?: string | null
          status?: string
          telegram_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          gateway_response?: string | null
          id?: string
          message?: string
          number?: string
          price?: number
          request_key?: string
          settled_at?: string | null
          status?: string
          telegram_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          body: string
          created_at: string
          from_admin: boolean
          id: number
          image_url: string | null
          thread_id: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          from_admin?: boolean
          id?: number
          image_url?: string | null
          thread_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          from_admin?: boolean
          id?: number
          image_url?: string | null
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "support_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      support_threads: {
        Row: {
          admin_unread: number
          created_at: string
          device: string
          id: string
          ip: string
          last_at: string
          name: string
          phone: string
          status: string
          user_id: string
          user_unread: number
        }
        Insert: {
          admin_unread?: number
          created_at?: string
          device?: string
          id?: string
          ip?: string
          last_at?: string
          name: string
          phone: string
          status?: string
          user_id: string
          user_unread?: number
        }
        Update: {
          admin_unread?: number
          created_at?: string
          device?: string
          id?: string
          ip?: string
          last_at?: string
          name?: string
          phone?: string
          status?: string
          user_id?: string
          user_unread?: number
        }
        Relationships: []
      }
      tcp_config: {
        Row: {
          durations: number[]
          id: number
          normal_base: number
          notice: string
          panel_url: string
          photo: string
          reseller_base: number
          reseller_like_rate: number
          reset_limits: Json
        }
        Insert: {
          durations?: number[]
          id?: number
          normal_base?: number
          notice?: string
          panel_url?: string
          photo?: string
          reseller_base?: number
          reseller_like_rate?: number
          reset_limits?: Json
        }
        Update: {
          durations?: number[]
          id?: number
          normal_base?: number
          notice?: string
          panel_url?: string
          photo?: string
          reseller_base?: number
          reseller_like_rate?: number
          reset_limits?: Json
        }
        Relationships: []
      }
      tcp_counters: {
        Row: {
          seq: number
          user_id: string
        }
        Insert: {
          seq?: number
          user_id: string
        }
        Update: {
          seq?: number
          user_id?: string
        }
        Relationships: []
      }
      tcp_operations: {
        Row: {
          action: string
          created_at: string
          finished_at: string | null
          id: string
          order_id: string
          outcome: string | null
          payload: Json
          request_key: string
          status: string
        }
        Insert: {
          action: string
          created_at?: string
          finished_at?: string | null
          id?: string
          order_id: string
          outcome?: string | null
          payload?: Json
          request_key: string
          status?: string
        }
        Update: {
          action?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          order_id?: string
          outcome?: string | null
          payload?: Json
          request_key?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "tcp_operations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "tcp_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      tcp_orders: {
        Row: {
          admin_approved: boolean
          api_response: Json | null
          audience: string
          bot_type: string
          created_at: string
          days: number
          expires_at: string
          friend_uids: string[]
          guild_join: boolean
          guildid: string
          id: string
          last_reset_at: string | null
          last_restart_at: string | null
          name: string
          notice: string
          panel_msg: string
          photo: string
          price: number
          provisioning: string
          request_key: string
          resets_limit: number
          resets_used: number
          status: string
          support_pin: string
          telegram_id: string | null
          timer: string
          token: string
          user_id: string
        }
        Insert: {
          admin_approved?: boolean
          api_response?: Json | null
          audience: string
          bot_type?: string
          created_at?: string
          days: number
          expires_at: string
          friend_uids: string[]
          guild_join?: boolean
          guildid?: string
          id?: string
          last_reset_at?: string | null
          last_restart_at?: string | null
          name: string
          notice?: string
          panel_msg?: string
          photo?: string
          price: number
          provisioning?: string
          request_key: string
          resets_limit: number
          resets_used?: number
          status?: string
          support_pin: string
          telegram_id?: string | null
          timer: string
          token: string
          user_id: string
        }
        Update: {
          admin_approved?: boolean
          api_response?: Json | null
          audience?: string
          bot_type?: string
          created_at?: string
          days?: number
          expires_at?: string
          friend_uids?: string[]
          guild_join?: boolean
          guildid?: string
          id?: string
          last_reset_at?: string | null
          last_restart_at?: string | null
          name?: string
          notice?: string
          panel_msg?: string
          photo?: string
          price?: number
          provisioning?: string
          request_key?: string
          resets_limit?: number
          resets_used?: number
          status?: string
          support_pin?: string
          telegram_id?: string | null
          timer?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      tcp_resellers: {
        Row: {
          created_at: string
          glory_wallet: boolean
          like_rate: number | null
          user_id: string
        }
        Insert: {
          created_at?: string
          glory_wallet?: boolean
          like_rate?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          glory_wallet?: boolean
          like_rate?: number | null
          user_id?: string
        }
        Relationships: []
      }
      tool_cache: {
        Row: {
          fetched_at: string
          info: Json
          uid: string
        }
        Insert: {
          fetched_at?: string
          info: Json
          uid: string
        }
        Update: {
          fetched_at?: string
          info?: Json
          uid?: string
        }
        Relationships: []
      }
      tool_hits: {
        Row: {
          actor: string
          created_at: string
          id: number
        }
        Insert: {
          actor: string
          created_at?: string
          id?: never
        }
        Update: {
          actor?: string
          created_at?: string
          id?: never
        }
        Relationships: []
      }
      tool_nonces: {
        Row: {
          created_at: string
          expires_at: string
          nonce: string
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at: string
          nonce: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          nonce?: string
          user_id?: string
        }
        Relationships: []
      }
      turnstile_daily: {
        Row: {
          day: string
          user_id: string
          verified_at: string
        }
        Insert: {
          day: string
          user_id: string
          verified_at?: string
        }
        Update: {
          day?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      turnstile_used_tokens: {
        Row: {
          token_hash: string
          used_at: string
        }
        Insert: {
          token_hash: string
          used_at?: string
        }
        Update: {
          token_hash?: string
          used_at?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          created_at: string
          detail: Json
          id: number
          kind: string
          ok: boolean
          user_id: string
        }
        Insert: {
          created_at?: string
          detail?: Json
          id?: never
          kind: string
          ok?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: Json
          id?: never
          kind?: string
          ok?: boolean
          user_id?: string
        }
        Relationships: []
      }
      user_devices: {
        Row: {
          browser: string | null
          country: string | null
          details: string | null
          device_id: string
          ip: string | null
          last_seen: string
          model: string | null
          platform: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          browser?: string | null
          country?: string | null
          details?: string | null
          device_id: string
          ip?: string | null
          last_seen?: string
          model?: string | null
          platform?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          browser?: string | null
          country?: string | null
          details?: string | null
          device_id?: string
          ip?: string | null
          last_seen?: string
          model?: string | null
          platform?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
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
      acquire_job_lock: {
        Args: { _name: string; _seconds: number }
        Returns: boolean
      }
      admin_adjust_balance: {
        Args: {
          _admin: string
          _amount: number
          _ip: string
          _reason: string
          _user: string
        }
        Returns: number
      }
      admin_adjust_bonus: {
        Args: {
          _admin: string
          _amount: number
          _ip: string
          _reason: string
          _user: string
        }
        Returns: number
      }
      admin_decide_tcp_order: {
        Args: { _admin: string; _approve: boolean; _id: string }
        Returns: Json
      }
      admin_live_stats: { Args: { _window_seconds: number }; Returns: Json }
      admin_refund_auto_like: {
        Args: { _admin: string; _ip: string; _sub: string }
        Returns: number
      }
      admin_refund_order: {
        Args: { _admin: string; _id: number; _ip: string }
        Returns: number
      }
      admin_refund_tcp_order: {
        Args: { _admin: string; _id: string; _ip: string }
        Returns: Json
      }
      admit_api_request: { Args: { _key: string }; Returns: number }
      apply_auto_like_run: {
        Args: {
          _delivered: number
          _note: string
          _requested: number
          _source: string
          _sub: string
        }
        Returns: number
      }
      approve_admin_device: { Args: { _id: string }; Returns: undefined }
      approve_deposit: { Args: { _id: number }; Returns: undefined }
      approve_deposit_telegram: { Args: { _id: number }; Returns: Json }
      auto_like_uid_head: { Args: { _uid: string }; Returns: string }
      begin_like_queue_attempt: {
        Args: { _job: string; _owner: string }
        Returns: Json
      }
      begin_tcp_operation: { Args: { _id: string }; Returns: Json }
      can_overdraw: { Args: { _user: string }; Returns: boolean }
      claim_autolike_day_refund: {
        Args: { _amount: number; _day: string; _missed: number; _sub: string; _uid: string; _user: string }
        Returns: boolean
      }
      claim_like_api: {
        Args: { _skip?: string }
        Returns: {
          active: boolean
          consecutive_fails: number
          cooldown_until: string | null
          created_at: string
          daily_limit: number | null
          delivered_today: number
          fail_count: number
          id: string
          last_error: string | null
          last_used_at: string | null
          name: string
          preferred: boolean
          queue_position: number | null
          quota_mode: string
          success_count: number
          url: string
          used_today: number
          used_total: number
        }
        SetofOptions: {
          from: "*"
          to: "like_apis"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_like_queue_job: { Args: { _owner: string }; Returns: Json }
      claim_paid_order: { Args: { _id: number }; Returns: boolean }
      claim_referral: { Args: { _code: string }; Returns: boolean }
      complete_manual_order: {
        Args: { _code?: string; _id: number; _ok: boolean }
        Returns: undefined
      }
      complete_profile_setup: {
        Args: { _avatar: string; _name: string }
        Returns: undefined
      }
      confirm_tcp_charge: {
        Args: { _id: string; _paid: boolean }
        Returns: Json
      }
      email_registered: { Args: { _email: string }; Returns: boolean }
      enqueue_daily_like_jobs: { Args: never; Returns: number }
      enqueue_like_delivery: {
        Args: {
          _key: string
          _kind: string
          _order?: number
          _requested: number
          _source: string
          _sub?: string
          _target?: string
          _telegram?: string
          _uid: string
        }
        Returns: string
      }
      export_auth_credentials: { Args: never; Returns: Json }
      export_shop_backup: { Args: never; Returns: Json }
      finish_like_queue_job: {
        Args: {
          _cancelled?: boolean
          _job: string
          _owner: string
          _unavailable?: boolean
        }
        Returns: Json
      }
      finish_order: {
        Args: { _id: number; _note: string; _ok: boolean }
        Returns: undefined
      }
      finish_referral_credit: { Args: { _id: number }; Returns: undefined }
      finish_tcp_operation: {
        Args: {
          _id: string
          _msg?: string
          _outcome: string
          _panel_name?: string
        }
        Returns: undefined
      }
      gen_ref_code: { Args: never; Returns: string }
      get_auth_user_id: { Args: { _email: string }; Returns: string }
      glory_settle: {
        Args: {
          _code: string
          _delivered: number
          _id: string
          _note: string
          _refund: number
        }
        Returns: Json
      }
      glory_wallet_charge: { Args: { _id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      like_charge: {
        Args: { _delivered: number; _ordered: number; _price: number }
        Returns: number
      }
      merge_auto_like_order: {
        Args: {
          _name: string
          _nick: string
          _order: number
          _price: number
          _total: number
          _uid: string
          _user: string
        }
        Returns: Json
      }
      my_referral_stats: { Args: never; Returns: Json }
      my_uid_queue: {
        Args: never
        Returns: {
          ahead_count: number
          ahead_likes: number
          behind_count: number
          behind_likes: number
          is_head: boolean
          sub_id: string
        }[]
      }
      pending_referral_credits: {
        Args: { _buyer?: string; _referrer?: string }
        Returns: Json
      }
      place_order: {
        Args: {
          _likes: number
          _name: string
          _nick: string
          _price: number
          _uid: string
          _user: string
        }
        Returns: number
      }
      place_order_telegram: {
        Args: {
          _category: string
          _likes: number
          _name: string
          _nick: string
          _price: number
          _product: string
          _uid: string
          _user: string
        }
        Returns: number
      }
      place_order_telegram_v2: {
        Args: {
          _category: string
          _likes: number
          _name: string
          _nick: string
          _price: number
          _product: string
          _uid: string
          _user: string
        }
        Returns: number
      }
      prepare_tcp_order: {
        Args: {
          _days: number
          _friends: string[]
          _guild: string
          _join: boolean
          _key: string
          _name: string
          _user: string
        }
        Returns: Json
      }
      prepare_tcp_order_v2: {
        Args: {
          _days: number
          _friends: string[]
          _guild: string
          _join: boolean
          _key: string
          _name: string
          _user: string
          _voice: boolean
        }
        Returns: Json
      }
      quota_day: { Args: never; Returns: string }
      recent_orders: {
        Args: never
        Returns: {
          nick: string
          package_name: string
          price: number
          uid: string
        }[]
      }
      record_like_api_result: {
        Args: { _delivered: number; _id: string; _note: string; _ok: boolean }
        Returns: undefined
      }
      record_like_queue_attempt: {
        Args: {
          _attempt: number
          _body: Json
          _delivered: number
          _job: string
          _note: string
          _ok: boolean
          _owner: string
        }
        Returns: undefined
      }
      recover_like_queue_owner: { Args: { _owner: string }; Returns: string }
      reserve_api_slot: { Args: never; Returns: number }
      reserve_sms: {
        Args: { _key: string; _msg: string; _number: string; _user: string }
        Returns: {
          created_at: string
          gateway_response: string | null
          id: string
          message: string
          number: string
          price: number
          request_key: string
          settled_at: string | null
          status: string
          telegram_id: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "sms_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reserve_tcp_operation: {
        Args: {
          _action: string
          _key: string
          _order: string
          _payload: Json
          _user: string
        }
        Returns: string
      }
      reset_like_queue_day: { Args: never; Returns: undefined }
      resolve_tcp_operation: {
        Args: { _id: string; _outcome: string }
        Returns: undefined
      }
      resolve_uncertain_like_job: {
        Args: { _delivered: number; _job: string }
        Returns: undefined
      }
      return_bonus: {
        Args: { _amount: number; _user: string }
        Returns: undefined
      }
      set_avatar_for: { Args: { _uid: string; _url: string }; Returns: string }
      set_my_avatar: { Args: { _url: string }; Returns: undefined }
      set_my_language: { Args: { _lang: string }; Returns: undefined }
      settle_auto_like_remainders: { Args: never; Returns: number }
      settle_gateway_payment: {
        Args: { _amount: number; _intent: string; _transaction: string }
        Returns: Json
      }
      settle_likes_order: {
        Args: { _delivered: number; _id: number; _note: string; _resp: Json }
        Returns: Json
      }
      settle_order_telegram: {
        Args: { _delivered: number; _id: number; _note: string; _resp: Json }
        Returns: Json
      }
      settle_sms: {
        Args: { _id: string; _resp: string; _status: string }
        Returns: {
          created_at: string
          gateway_response: string | null
          id: string
          message: string
          number: string
          price: number
          request_key: string
          settled_at: string | null
          status: string
          telegram_id: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "sms_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      shift_like_api: { Args: { _dir: number }; Returns: number }
      shift_like_queue_pair: { Args: { _dir: number }; Returns: number }
      stage_legacy_referral_credit: {
        Args: { _expected: number; _ids: number[]; _user: string }
        Returns: number
      }
      swap_api_key: {
        Args: { _hash: string; _last4: string; _prefix: string; _user: string }
        Returns: string
      }
      take_bonus: { Args: { _price: number; _user: string }; Returns: number }
      take_bonus_after_main: {
        Args: { _main: number; _price: number; _user: string }
        Returns: number
      }
      tcp_fixed_price: {
        Args: { _base: number; _days: number }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
