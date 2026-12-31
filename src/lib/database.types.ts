// Sinh tự động bằng `npm run gen:types`. Không sửa tay.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      annotations: {
        Row: {
          anchor: NonNullable<Json>
          color: string | null
          created_at: string
          id: string
          ink: Json | null
          item_id: string
          kind: string
          label: string | null
          note_md: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anchor?: NonNullable<Json>
          color?: string | null
          created_at?: string
          id?: string
          ink?: Json | null
          item_id: string
          kind: string
          label?: string | null
          note_md?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          anchor?: NonNullable<Json>
          color?: string | null
          created_at?: string
          id?: string
          ink?: Json | null
          item_id?: string
          kind?: string
          label?: string | null
          note_md?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "annotations_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "annotations_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_migrations: {
        Row: {
          applied_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string
          id: string
        }
        Update: {
          applied_at?: string
          id?: string
        }
        Relationships: []
      }
      assets: {
        Row: {
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          item_id: string | null
          mime: string
          name: string
          sha256: string | null
          size_bytes: number
          space_id: string
          storage_path: string
          updated_at: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          item_id?: string | null
          mime: string
          name: string
          sha256?: string | null
          size_bytes: number
          space_id: string
          storage_path: string
          updated_at?: string
          width?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          item_id?: string | null
          mime?: string
          name?: string
          sha256?: string | null
          size_bytes?: number
          space_id?: string
          storage_path?: string
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assets_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assets_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      attempts: {
        Row: {
          answers: NonNullable<Json>
          blank: number
          client_id: string
          config: NonNullable<Json>
          correct: number
          created_at: string
          duration_s: number
          finished_at: string | null
          id: string
          mode: string
          quiz_id: string
          started_at: string
          total: number
          updated_at: string
          user_id: string
          wrong: number
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          blank?: number
          client_id: string
          config?: NonNullable<Json>
          correct?: number
          created_at?: string
          duration_s?: number
          finished_at?: string | null
          id?: string
          mode: string
          quiz_id: string
          started_at?: string
          total?: number
          updated_at?: string
          user_id: string
          wrong?: number
        }
        Update: {
          answers?: NonNullable<Json>
          blank?: number
          client_id?: string
          config?: NonNullable<Json>
          correct?: number
          created_at?: string
          duration_s?: number
          finished_at?: string | null
          id?: string
          mode?: string
          quiz_id?: string
          started_at?: string
          total?: number
          updated_at?: string
          user_id?: string
          wrong?: number
        }
        Relationships: [
          {
            foreignKeyName: "attempts_quiz_id_fkey"
            columns: ["quiz_id"]
            referencedRelation: "quizzes"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "attempts_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string | null
          actor_role: string
          created_at: string
          diff: NonNullable<Json>
          entity: string
          entity_id: string | null
          entity_label: string | null
          id: number
          item_id: string | null
          space_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string
          created_at?: string
          diff?: NonNullable<Json>
          entity: string
          entity_id?: string | null
          entity_label?: string | null
          id?: never
          item_id?: string | null
          space_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string | null
          actor_role?: string
          created_at?: string
          diff?: NonNullable<Json>
          entity?: string
          entity_id?: string | null
          entity_label?: string | null
          id?: never
          item_id?: string | null
          space_id?: string | null
        }
        Relationships: []
      }
      backup_requests: {
        Row: {
          error: string | null
          finished_at: string | null
          id: number
          object_key: string | null
          requested_at: string
          requested_by: string | null
          size_bytes: number | null
          started_at: string | null
          status: string
          backup_row: Json | null
        }
        ComputedFields: "backup_row"
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: never
          object_key?: string | null
          requested_at?: string
          requested_by?: string | null
          size_bytes?: number | null
          started_at?: string | null
          status?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: never
          object_key?: string | null
          requested_at?: string
          requested_by?: string | null
          size_bytes?: number | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "backup_requests_requested_by_fkey"
            columns: ["requested_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_rate: {
        Row: {
          key: string
          n: number
          scope: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          key: string
          n?: number
          scope: string
          window_start: string
        }
        Update: {
          key?: string
          n?: number
          scope?: string
          window_start?: string
        }
        Relationships: []
      }
      exam_sessions: {
        Row: {
          attempt_id: string | null
          auto_submitted: boolean
          blank: number
          choices: NonNullable<Json>
          client_id: string | null
          config: NonNullable<Json>
          correct: number
          created_at: string
          deadline_at: string | null
          duration_s: number | null
          id: string
          late: boolean
          question_ids: string[]
          quiz_id: string
          results: Json | null
          saves: number
          secret_hash: string | null
          started_at: string
          submitted_at: string | null
          time_fixed: boolean
          time_limit_s: number | null
          time_unverified: boolean
          total: number
          updated_at: string
          user_id: string | null
          wrong: number
        }
        ComputedFields: never
        Insert: {
          attempt_id?: string | null
          auto_submitted?: boolean
          blank?: number
          choices?: NonNullable<Json>
          client_id?: string | null
          config?: NonNullable<Json>
          correct?: number
          created_at?: string
          deadline_at?: string | null
          duration_s?: number | null
          id?: string
          late?: boolean
          question_ids: string[]
          quiz_id: string
          results?: Json | null
          saves?: number
          secret_hash?: string | null
          started_at?: string
          submitted_at?: string | null
          time_fixed?: boolean
          time_limit_s?: number | null
          time_unverified?: boolean
          total?: number
          updated_at?: string
          user_id?: string | null
          wrong?: number
        }
        Update: {
          attempt_id?: string | null
          auto_submitted?: boolean
          blank?: number
          choices?: NonNullable<Json>
          client_id?: string | null
          config?: NonNullable<Json>
          correct?: number
          created_at?: string
          deadline_at?: string | null
          duration_s?: number | null
          id?: string
          late?: boolean
          question_ids?: string[]
          quiz_id?: string
          results?: Json | null
          saves?: number
          secret_hash?: string | null
          started_at?: string
          submitted_at?: string | null
          time_fixed?: boolean
          time_limit_s?: number | null
          time_unverified?: boolean
          total?: number
          updated_at?: string
          user_id?: string | null
          wrong?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_attempt_id_fkey"
            columns: ["attempt_id"]
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sessions_quiz_id_fkey"
            columns: ["quiz_id"]
            referencedRelation: "quizzes"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "exam_sessions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      import_runs: {
        Row: {
          actor_id: string | null
          base_updated_at: string | null
          created_at: string
          created_section_ids: string[]
          deleted_question_ids: string[]
          id: string
          inserted_question_ids: string[]
          item_id: string
          kind: string
          mode: string
          snapshot: Json | null
          snapshot_bytes: number
          source: NonNullable<Json>
          space_id: string
          stats: NonNullable<Json>
          target_meta: Json | null
          target_updated_at: string | null
          undoable: boolean
          undone_at: string | null
          undone_by: string | null
          import_run_stale: boolean | null
        }
        ComputedFields: "import_run_stale"
        Insert: {
          actor_id?: string | null
          base_updated_at?: string | null
          created_at?: string
          created_section_ids?: string[]
          deleted_question_ids?: string[]
          id?: string
          inserted_question_ids?: string[]
          item_id: string
          kind: string
          mode: string
          snapshot?: Json | null
          snapshot_bytes?: number
          source?: NonNullable<Json>
          space_id: string
          stats?: NonNullable<Json>
          target_meta?: Json | null
          target_updated_at?: string | null
          undoable?: boolean
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          actor_id?: string | null
          base_updated_at?: string | null
          created_at?: string
          created_section_ids?: string[]
          deleted_question_ids?: string[]
          id?: string
          inserted_question_ids?: string[]
          item_id?: string
          kind?: string
          mode?: string
          snapshot?: Json | null
          snapshot_bytes?: number
          source?: NonNullable<Json>
          space_id?: string
          stats?: NonNullable<Json>
          target_meta?: Json | null
          target_updated_at?: string | null
          undoable?: boolean
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_runs_actor_id_fkey"
            columns: ["actor_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_runs_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_runs_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_runs_undone_by_fkey"
            columns: ["undone_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string | null
          max_uses: number
          note: string | null
          revoked_at: string | null
          role: string
          space_id: string | null
          used_count: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          max_uses?: number
          note?: string | null
          revoked_at?: string | null
          role?: string
          space_id?: string | null
          used_count?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          max_uses?: number
          note?: string | null
          revoked_at?: string | null
          role?: string
          space_id?: string | null
          used_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "invite_codes_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invite_codes_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_redemptions: {
        Row: {
          code: string
          redeemed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          redeemed_at?: string
          user_id: string
        }
        Update: {
          code?: string
          redeemed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invite_redemptions_code_fkey"
            columns: ["code"]
            referencedRelation: "invite_codes"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "invite_redemptions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      item_files: {
        Row: {
          allow_download: boolean
          created_at: string
          item_id: string
          mime: string
          original_name: string | null
          page_count: number | null
          sha256: string | null
          size_bytes: number
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_download?: boolean
          created_at?: string
          item_id: string
          mime: string
          original_name?: string | null
          page_count?: number | null
          sha256?: string | null
          size_bytes: number
          storage_path: string
          updated_at?: string
        }
        Update: {
          allow_download?: boolean
          created_at?: string
          item_id?: string
          mime?: string
          original_name?: string | null
          page_count?: number | null
          sha256?: string | null
          size_bytes?: number
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_files_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          group_label: string | null
          id: string
          slug: string
          sort_order: number
          space_id: string
          status: string
          summary: string | null
          title: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          group_label?: string | null
          id?: string
          slug: string
          sort_order?: number
          space_id: string
          status?: string
          summary?: string | null
          title: string
          type: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          group_label?: string | null
          id?: string
          slug?: string
          sort_order?: number
          space_id?: string
          status?: string
          summary?: string | null
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "items_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "items_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string | null
          item_id: string
          position: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          item_id: string
          position?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          item_id?: string
          position?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_search: {
        Row: {
          body_text: string
          item_id: string
          tsv: unknown
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_text?: string
          item_id: string
          tsv?: unknown
          updated_at?: string
        }
        Update: {
          body_text?: string
          item_id?: string
          tsv?: unknown
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_search_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "lessons"
            referencedColumns: ["item_id"]
          },
        ]
      }
      lessons: {
        Row: {
          body_md: string
          created_at: string
          item_id: string
          layout: string
          reading_minutes: number
          source: Json | null
          tags: string[]
          toc: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body_md?: string
          created_at?: string
          item_id: string
          layout?: string
          reading_minutes?: number
          source?: Json | null
          tags?: string[]
          toc?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          body_md?: string
          created_at?: string
          item_id?: string
          layout?: string
          reading_minutes?: number
          source?: Json | null
          tags?: string[]
          toc?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      links: {
        Row: {
          created_at: string
          item_id: string
          note_md: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          note_md?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          item_id?: string
          note_md?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "links_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      ops_status: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          disabled: boolean
          display_name: string
          email: string | null
          id: string
          last_seen_at: string | null
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disabled?: boolean
          display_name: string
          email?: string | null
          id: string
          last_seen_at?: string | null
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          disabled?: boolean
          display_name?: string
          email?: string | null
          id?: string
          last_seen_at?: string | null
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      prompt_overrides: {
        Row: {
          based_on_version: number
          body: string
          template_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          based_on_version: number
          body: string
          template_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          based_on_version?: number
          body?: string
          template_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prompt_overrides_updated_by_fkey"
            columns: ["updated_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      question_asset_refs: {
        Row: {
          name: string
          part: string
          question_id: string
          quiz_id: string
        }
        ComputedFields: never
        Insert: {
          name: string
          part: string
          question_id: string
          quiz_id: string
        }
        Update: {
          name?: string
          part?: string
          question_id?: string
          quiz_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_asset_refs_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_stats: {
        Row: {
          correct: number
          created_at: string
          due_at: string | null
          flagged: boolean
          last_answered_at: string | null
          last_ok: boolean | null
          last_wrong_at: string | null
          question_id: string
          quiz_id: string
          seen: number
          srs_ease: number
          srs_interval_days: number
          srs_reps: number
          updated_at: string
          user_id: string
          wrong: number
        }
        ComputedFields: never
        Insert: {
          correct?: number
          created_at?: string
          due_at?: string | null
          flagged?: boolean
          last_answered_at?: string | null
          last_ok?: boolean | null
          last_wrong_at?: string | null
          question_id: string
          quiz_id: string
          seen?: number
          srs_ease?: number
          srs_interval_days?: number
          srs_reps?: number
          updated_at?: string
          user_id: string
          wrong?: number
        }
        Update: {
          correct?: number
          created_at?: string
          due_at?: string | null
          flagged?: boolean
          last_answered_at?: string | null
          last_ok?: boolean | null
          last_wrong_at?: string | null
          question_id?: string
          quiz_id?: string
          seen?: number
          srs_ease?: number
          srs_interval_days?: number
          srs_reps?: number
          updated_at?: string
          user_id?: string
          wrong?: number
        }
        Relationships: [
          {
            foreignKeyName: "question_stats_question_id_fkey"
            columns: ["question_id"]
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_stats_quiz_id_fkey"
            columns: ["quiz_id"]
            referencedRelation: "quizzes"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "question_stats_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          answer: NonNullable<Json>
          created_at: string
          difficulty: number | null
          explanation_md: string | null
          flags: string[]
          id: string
          lock_options: boolean
          number: number
          options: NonNullable<Json>
          quiz_id: string
          section_id: string
          sort_order: number
          source_ref: string | null
          stem_md: string
          tags: string[]
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: NonNullable<Json>
          created_at?: string
          difficulty?: number | null
          explanation_md?: string | null
          flags?: string[]
          id?: string
          lock_options?: boolean
          number: number
          options?: NonNullable<Json>
          quiz_id: string
          section_id: string
          sort_order?: number
          source_ref?: string | null
          stem_md: string
          tags?: string[]
          type: string
          updated_at?: string
        }
        Update: {
          answer?: NonNullable<Json>
          created_at?: string
          difficulty?: number | null
          explanation_md?: string | null
          flags?: string[]
          id?: string
          lock_options?: boolean
          number?: number
          options?: NonNullable<Json>
          quiz_id?: string
          section_id?: string
          sort_order?: number
          source_ref?: string | null
          stem_md?: string
          tags?: string[]
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "questions_quiz_id_fkey"
            columns: ["quiz_id"]
            referencedRelation: "quizzes"
            referencedColumns: ["item_id"]
          },
          {
            foreignKeyName: "questions_section_id_fkey"
            columns: ["section_id"]
            referencedRelation: "quiz_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_sections: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          quiz_id: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          quiz_id: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          quiz_id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_sections_quiz_id_fkey"
            columns: ["quiz_id"]
            referencedRelation: "quizzes"
            referencedColumns: ["item_id"]
          },
        ]
      }
      quizzes: {
        Row: {
          created_at: string
          item_id: string
          language: string
          question_count: number
          settings: NonNullable<Json>
          source: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          item_id: string
          language?: string
          question_count?: number
          settings?: NonNullable<Json>
          source?: Json | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          item_id?: string
          language?: string
          question_count?: number
          settings?: NonNullable<Json>
          source?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quizzes_item_id_fkey"
            columns: ["item_id"]
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      restore_requests: {
        Row: {
          admin_email: string
          code_attempts: number
          code_expires_at: string | null
          code_hash: string | null
          confirmed_at: string | null
          error: string | null
          finished_at: string | null
          id: number
          object_key: string
          requested_at: string
          requested_by: string | null
          safety_backup: string | null
          size_bytes: number | null
          started_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_email: string
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          confirmed_at?: string | null
          error?: string | null
          finished_at?: string | null
          id?: never
          object_key: string
          requested_at?: string
          requested_by?: string | null
          safety_backup?: string | null
          size_bytes?: number | null
          started_at?: string | null
          status?: string
        }
        Update: {
          admin_email?: string
          code_attempts?: number
          code_expires_at?: string | null
          code_hash?: string | null
          confirmed_at?: string | null
          error?: string | null
          finished_at?: string | null
          id?: never
          object_key?: string
          requested_at?: string
          requested_by?: string | null
          safety_backup?: string | null
          size_bytes?: number | null
          started_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "restore_requests_requested_by_fkey"
            columns: ["requested_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          created_at: string
          default_grant_ttl: string
          id: boolean
          og_image_path: string | null
          signup_enabled: boolean
          site_name: string
          tagline: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_grant_ttl?: string
          id?: boolean
          og_image_path?: string | null
          signup_enabled?: boolean
          site_name?: string
          tagline?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_grant_ttl?: string
          id?: boolean
          og_image_path?: string | null
          signup_enabled?: boolean
          site_name?: string
          tagline?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      space_grants: {
        Row: {
          created_at: string
          expires_at: string
          granted_at: string
          password_version: number
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          granted_at?: string
          password_version: number
          space_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          granted_at?: string
          password_version?: number
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_grants_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_members: {
        Row: {
          created_at: string
          role: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role?: string
          space_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_members_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "space_members_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      space_secrets: {
        Row: {
          created_at: string
          password_hash: string
          space_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          password_hash: string
          space_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          password_hash?: string
          space_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "space_secrets_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      space_view_daily: {
        Row: {
          day: string
          item_key: string
          space_id: string
          views: number
          visitors: number
        }
        ComputedFields: never
        Insert: {
          day: string
          item_key?: string
          space_id: string
          views?: number
          visitors?: number
        }
        Update: {
          day?: string
          item_key?: string
          space_id?: string
          views?: number
          visitors?: number
        }
        Relationships: [
          {
            foreignKeyName: "space_view_daily_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      spaces: {
        Row: {
          accent: string | null
          allow_duplicate: boolean
          cover_path: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          description_md: string | null
          grant_ttl: string
          icon: string | null
          id: string
          listed: boolean
          members_skip_password: boolean
          owner_id: string | null
          password_version: number
          published_at: string | null
          slug: string
          sort_order: number
          status: string
          title: string
          updated_at: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          accent?: string | null
          allow_duplicate?: boolean
          cover_path?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description_md?: string | null
          grant_ttl: string
          icon?: string | null
          id?: string
          listed?: boolean
          members_skip_password?: boolean
          owner_id?: string | null
          password_version?: number
          published_at?: string | null
          slug: string
          sort_order?: number
          status?: string
          title: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          accent?: string | null
          allow_duplicate?: boolean
          cover_path?: string | null
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          description_md?: string | null
          grant_ttl?: string
          icon?: string | null
          id?: string
          listed?: boolean
          members_skip_password?: boolean
          owner_id?: string | null
          password_version?: number
          published_at?: string | null
          slug?: string
          sort_order?: number
          status?: string
          title?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "spaces_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spaces_owner_id_fkey"
            columns: ["owner_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_gc_queue: {
        Row: {
          area: string
          attempts: number
          claimed_at: string | null
          enqueued_at: string
          id: number
          path: string
          space_id: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          attempts?: number
          claimed_at?: string | null
          enqueued_at?: string
          id?: never
          path: string
          space_id?: string | null
        }
        Update: {
          area?: string
          attempts?: number
          claimed_at?: string | null
          enqueued_at?: string
          id?: never
          path?: string
          space_id?: string | null
        }
        Relationships: []
      }
      unlock_attempts: {
        Row: {
          created_at: string
          id: number
          space_id: string
          success: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          space_id: string
          success: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          space_id?: string
          success?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "unlock_attempts_space_id_fkey"
            columns: ["space_id"]
            referencedRelation: "spaces"
            referencedColumns: ["id"]
          },
        ]
      }
      user_wallpapers: {
        Row: {
          created_at: string
          id: string
          mime: string
          size_bytes: number
          slot: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mime: string
          size_bytes: number
          slot: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mime?: string
          size_bytes?: number
          slot?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_wallpapers_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      view_ip_day: {
        Row: {
          day: string
          ip_hash: string
          n: number
        }
        ComputedFields: never
        Insert: {
          day: string
          ip_hash: string
          n?: number
        }
        Update: {
          day?: string
          ip_hash?: string
          n?: number
        }
        Relationships: []
      }
      view_salts: {
        Row: {
          day: string
          salt: string
        }
        ComputedFields: never
        Insert: {
          day: string
          salt: string
        }
        Update: {
          day?: string
          salt?: string
        }
        Relationships: []
      }
      view_seen: {
        Row: {
          day: string
          hash: string
          item_key: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          hash: string
          item_key: string
          space_id: string
        }
        Update: {
          day?: string
          hash?: string
          item_key?: string
          space_id?: string
        }
        Relationships: []
      }
      wallpaper_prefs: {
        Row: {
          active_id: string | null
          blur: number
          cover: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_id?: string | null
          blur?: number
          cover?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          active_id?: string | null
          blur?: number
          cover?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallpaper_prefs_active_id_fkey"
            columns: ["active_id"]
            referencedRelation: "user_wallpapers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallpaper_prefs_user_id_fkey"
            columns: ["user_id"]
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
      ack_storage_gc: { Args: { p_ids: number[] }; Returns: number }
      add_space_member: {
        Args: { p_email: string; p_role?: string; p_space_id: string }
        Returns: Json
      }
      add_wallpaper: {
        Args: { p_mime: string; p_size_bytes: number; p_slot: number }
        Returns: Json
      }
      admin_status: { Args: Record<PropertyKey, never>; Returns: Json }
      annotation_anchor_reason: {
        Args: { p_anchor: Json; p_type: string }
        Returns: string
      }
      annotation_user_ink_cap: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      annotation_user_row_cap: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      audit_account_event: {
        Args: { p_event: string; p_user: string }
        Returns: boolean
      }
      audit_actor: {
        Args: Record<PropertyKey, never>
        Returns: Record<string, unknown>
      }
      audit_attribute_account_delete: {
        Args: { p_actor: string; p_user: string }
        Returns: number
      }
      audit_cap: { Args: { p_diff: Json; p_keys: string[] }; Returns: Json }
      audit_clean: {
        Args: { p_drop: string[]; p_row: Json; p_strip: boolean }
        Returns: Json
      }
      audit_pick: { Args: { p_keys: string[]; p_row: Json }; Returns: Json }
      audit_retention: { Args: Record<PropertyKey, never>; Returns: string }
      backup_claim: { Args: Record<PropertyKey, never>; Returns: number }
      backup_finish: {
        Args: {
          p_error?: string
          p_id: number
          p_object_key?: string
          p_ok: boolean
          p_size_bytes?: number
        }
        Returns: undefined
      }
      backup_row: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["backup_requests"]["Row"],
            Database["public"]["Tables"]["backup_requests"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      can_create_space: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_delete_content_object: { Args: { p_path: string }; Returns: boolean }
      can_duplicate_from: { Args: { p_space: string }; Returns: boolean }
      can_duplicate_space: { Args: { p_space_id: string }; Returns: boolean }
      can_edit_item: { Args: { p_item_id: string }; Returns: boolean }
      can_edit_space: { Args: { p_space_id: string }; Returns: boolean }
      can_manage_space: { Args: { p_space_id: string }; Returns: boolean }
      can_read_content_object: { Args: { p_path: string }; Returns: boolean }
      can_read_item_rows: { Args: { p_item_id: string }; Returns: boolean }
      can_read_wallpaper: { Args: { p_path: string }; Returns: boolean }
      can_view_asset: {
        Args: { p_item_id: string; p_space_id: string }
        Returns: boolean
      }
      can_view_asset_row: {
        Args: { p_item_id: string; p_name: string; p_space_id: string }
        Returns: boolean
      }
      can_view_item: { Args: { p_item_id: string }; Returns: boolean }
      can_view_space: { Args: { p_space_id: string }; Returns: boolean }
      can_write_content_object: { Args: { p_path: string }; Returns: boolean }
      can_write_item: { Args: { p_item_id: string }; Returns: boolean }
      can_write_public_media: { Args: { p_path: string }; Returns: boolean }
      can_write_space: { Args: { p_space_id: string }; Returns: boolean }
      can_write_wallpaper: { Args: { p_path: string }; Returns: boolean }
      check_embedded_answers: {
        Args: { p_answers: Json; p_lesson_item_id: string }
        Returns: Json
      }
      check_invite: { Args: { p_code: string }; Returns: Json }
      claim_storage_gc: {
        Args: { p_limit?: number }
        Returns: {
          area: string
          id: number
          path: string
        }[]
      }
      cleanup_access_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_progress_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      clear_question_flags: { Args: { p_ids: string[] }; Returns: number }
      content_path_matches: {
        Args: { p_item_id: string; p_path: string; p_space_id: string }
        Returns: boolean
      }
      create_invite:
        | {
            Args: {
              p_expires_at?: string
              p_max_uses?: number
              p_note?: string
              p_role?: string
            }
            Returns: string
          }
        | {
            Args: {
              p_expires_at: string
              p_max_uses: number
              p_note: string
              p_role: string
              p_space_id: string
            }
            Returns: string
          }
      current_role_name: { Args: Record<PropertyKey, never>; Returns: string }
      delete_assets: { Args: { p_ids: string[] }; Returns: string[] }
      delete_my_annotations: {
        Args: { p_item_id?: string; p_kinds?: string[] }
        Returns: number
      }
      delete_my_progress: { Args: { p_item_id?: string }; Returns: Json }
      delete_questions: { Args: { p_ids: string[] }; Returns: number }
      delete_section: { Args: { p_section_id: string }; Returns: undefined }
      duplicate_asset_name: {
        Args: { p_avoid: string[]; p_name: string; p_space_id: string }
        Returns: string
      }
      duplicate_file_segment: { Args: { p_path: string }; Returns: string }
      duplicate_item: {
        Args: {
          p_item_id: string
          p_slug: string
          p_target_space_id: string
          p_title: string
        }
        Returns: Json
      }
      duplicate_item_core: {
        Args: {
          p_copy_shared: boolean
          p_slug: string
          p_sort_order: number
          p_src_id: string
          p_status: string
          p_target_space_id: string
          p_title: string
        }
        Returns: Json
      }
      duplicate_rename_asset_refs: {
        Args: { p_map: Json; p_md: string }
        Returns: string
      }
      duplicate_space: {
        Args: { p_slug: string; p_space_id: string; p_title: string }
        Returns: Json
      }
      exam_client_net: { Args: { p_headers: Json }; Returns: string }
      exam_compact_choice: {
        Args: { p_c: Json; p_type: string }
        Returns: Json
      }
      exam_create: {
        Args: { p_lazy: boolean; p_payload: Json }
        Returns: {
          attempt_id: string | null
          auto_submitted: boolean
          blank: number
          choices: NonNullable<Json>
          client_id: string | null
          config: NonNullable<Json>
          correct: number
          created_at: string
          deadline_at: string | null
          duration_s: number | null
          id: string
          late: boolean
          question_ids: string[]
          quiz_id: string
          results: Json | null
          saves: number
          secret_hash: string | null
          started_at: string
          submitted_at: string | null
          time_fixed: boolean
          time_limit_s: number | null
          time_unverified: boolean
          total: number
          updated_at: string
          user_id: string | null
          wrong: number
        }
        SetofOptions: {
          from: "*"
          to: "exam_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      exam_finalize: {
        Args: {
          p_auto: boolean
          p_choices: Json
          p_duration: number
          p_id: string
        }
        Returns: undefined
      }
      exam_headers: { Args: Record<PropertyKey, never>; Returns: Json }
      exam_limits: { Args: Record<PropertyKey, never>; Returns: Json }
      exam_paper_json: { Args: { p_session_id: string }; Returns: Json }
      exam_rate_hit: {
        Args: { p_key: string; p_scope: string }
        Returns: undefined
      }
      exam_rate_hit_rolling: {
        Args: { p_ident: string; p_scope: string }
        Returns: undefined
      }
      exam_rate_key: {
        Args: { p_extra: string; p_ident: string }
        Returns: string
      }
      exam_rate_key_day: {
        Args: { p_day: string; p_extra: string; p_ident: string }
        Returns: string
      }
      exam_result: {
        Args: { p_replayed: boolean; p_session_id: string }
        Returns: Json
      }
      exam_revealed_ids: { Args: { p_session_id: string }; Returns: string[] }
      exam_secret_hash: { Args: { p_secret: string }; Returns: string }
      exam_session_for: {
        Args: { p_id: string; p_lock: boolean; p_secret: string }
        Returns: {
          attempt_id: string | null
          auto_submitted: boolean
          blank: number
          choices: NonNullable<Json>
          client_id: string | null
          config: NonNullable<Json>
          correct: number
          created_at: string
          deadline_at: string | null
          duration_s: number | null
          id: string
          late: boolean
          question_ids: string[]
          quiz_id: string
          results: Json | null
          saves: number
          secret_hash: string | null
          started_at: string
          submitted_at: string | null
          time_fixed: boolean
          time_limit_s: number | null
          time_unverified: boolean
          total: number
          updated_at: string
          user_id: string | null
          wrong: number
        }
        SetofOptions: {
          from: "*"
          to: "exam_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      exam_state: {
        Args: { p_secret?: string; p_session_id: string }
        Returns: Json
      }
      exam_valid_choice: { Args: { p_c: Json }; Returns: boolean }
      export_quiz: { Args: { p_item_id: string }; Returns: Json }
      finalize_expired_exams: { Args: { p_limit?: number }; Returns: number }
      get_embedded_questions: {
        Args: { p_lesson_item_id: string; p_refs: Json }
        Returns: Json
      }
      get_exam_paper: {
        Args: { p_secret?: string; p_session_id: string }
        Returns: Json
      }
      get_exam_review: {
        Args: { p_secret?: string; p_session_id: string }
        Returns: Json
      }
      get_lesson: { Args: { p_item_id: string }; Returns: Json }
      get_quiz: { Args: { p_item_id: string }; Returns: Json }
      get_quiz_content: {
        Args: { p_item_id: string; p_mode: string }
        Returns: Json
      }
      has_other_active_admin: { Args: { p_user_id: string }; Returns: boolean }
      import_guest_progress: { Args: { p_payload: Json }; Returns: Json }
      import_quiz: {
        Args: { p_item_id: string; p_mode: string; p_payload: Json }
        Returns: Json
      }
      import_quiz_core: {
        Args: { p_item_id: string; p_mode: string; p_payload: Json }
        Returns: Json
      }
      import_run_stale: {
        Args: {
          p_run: Omit<
            Database["public"]["Tables"]["import_runs"]["Row"],
            Database["public"]["Tables"]["import_runs"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      import_snapshot_max_bytes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      import_source_clean: {
        Args: { p_src: Json; p_vias: string[] }
        Returns: Json
      }
      is_account: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_api_caller: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_editor: { Args: Record<PropertyKey, never>; Returns: boolean }
      item_live: { Args: { p_item_id: string }; Returns: boolean }
      jwt_is_anonymous: { Args: Record<PropertyKey, never>; Returns: boolean }
      lesson_guard: {
        Args: { p_edit: boolean; p_item_id: string }
        Returns: undefined
      }
      list_backups: { Args: { p_limit?: number }; Returns: Json }
      list_editable_spaces: {
        Args: { p_include_trashed?: boolean }
        Returns: {
          accent: string | null
          allow_duplicate: boolean
          cover_path: string | null
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          description_md: string | null
          grant_ttl: string
          icon: string | null
          id: string
          listed: boolean
          members_skip_password: boolean
          owner_id: string | null
          password_version: number
          published_at: string | null
          slug: string
          sort_order: number
          status: string
          title: string
          updated_at: string
          visibility: string
        }[]
        SetofOptions: {
          from: "*"
          to: "spaces"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      list_import_runs: { Args: { p_item_id: string }; Returns: Json }
      list_space_members: { Args: { p_space_id: string }; Returns: Json }
      list_trash: { Args: Record<PropertyKey, never>; Returns: Json }
      markdown_asset_refs: { Args: { p_md: string }; Returns: string[] }
      move_questions: {
        Args: { p_ids: string[]; p_section_id: string }
        Returns: number
      }
      my_annotations: {
        Args: { p_item_id?: string; p_kinds?: string[] }
        Returns: Json
      }
      my_bookmarks: { Args: Record<PropertyKey, never>; Returns: Json }
      my_due_questions: {
        Args: { p_limit?: number; p_quiz_id: string }
        Returns: string[]
      }
      my_due_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      my_exam_history: {
        Args: { p_limit?: number; p_quiz_id?: string }
        Returns: Json
      }
      my_lesson_progress: { Args: { p_item_id: string }; Returns: Json }
      my_progress: { Args: Record<PropertyKey, never>; Returns: Json }
      my_quiz_summary: { Args: { p_quiz_id: string }; Returns: Json }
      my_revealed_answers: { Args: { p_quiz_id: string }; Returns: Json }
      my_review_status: { Args: { p_quiz_id: string }; Returns: Json }
      my_space_progress: { Args: { p_space_id: string }; Returns: Json }
      my_wallpapers: { Args: Record<PropertyKey, never>; Returns: Json }
      my_wrong_questions: { Args: { p_quiz_id: string }; Returns: Json }
      ops_touch: { Args: { p_key: string }; Returns: undefined }
      path_uuid: { Args: { p_segment: string }; Returns: string }
      progress_grade: {
        Args: { p_answer: Json; p_choice: Json; p_type: string }
        Returns: boolean
      }
      progress_normalize_text: { Args: { p: string }; Returns: string }
      progress_overview: { Args: { p_user_id: string }; Returns: Json }
      progress_require_account: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      progress_score_pct: {
        Args: { p_correct: number; p_total: number }
        Returns: number
      }
      progress_wrong_ids: {
        Args: { p_quiz_id: string; p_user_id: string }
        Returns: Json
      }
      prune_audit_logs: { Args: Record<PropertyKey, never>; Returns: number }
      prune_exam_data: { Args: Record<PropertyKey, never>; Returns: Json }
      prune_import_runs: { Args: Record<PropertyKey, never>; Returns: Json }
      prune_job_log: { Args: Record<PropertyKey, never>; Returns: number }
      prune_view_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      publish_space: {
        Args: { p_publish: boolean; p_space_id: string }
        Returns: string
      }
      purge_expired_trash: { Args: Record<PropertyKey, never>; Returns: Json }
      purge_item: { Args: { p_item_id: string }; Returns: string[] }
      purge_space: { Args: { p_space_id: string }; Returns: string[] }
      question_options_text: { Args: { p_options: Json }; Returns: string }
      quiz_allows: {
        Args: { p_mode: string; p_quiz_id: string }
        Returns: boolean
      }
      quiz_asset_allowed: {
        Args: { p_item_id: string; p_name: string }
        Returns: boolean
      }
      quiz_asset_names: {
        Args: {
          p_parts: string[]
          p_question_ids?: string[]
          p_quiz_id: string
        }
        Returns: string[]
      }
      quiz_assets_json: {
        Args: { p_names: string[]; p_quiz_id: string }
        Returns: Json
      }
      quiz_fixed_time_s: { Args: { p_quiz_id: string }; Returns: number }
      quiz_guard: {
        Args: { p_edit: boolean; p_item_id: string }
        Returns: undefined
      }
      quiz_guest_allowed: { Args: { p_quiz_id: string }; Returns: boolean }
      quiz_is_secret: { Args: { p_quiz_id: string }; Returns: boolean }
      quiz_modes: { Args: { p_settings: Json }; Returns: string[] }
      quiz_object_allowed: {
        Args: { p_item_id: string; p_path: string }
        Returns: boolean
      }
      quiz_of_questions: {
        Args: { p_ids: string[]; p_strict: boolean }
        Returns: string
      }
      quiz_paper_json: { Args: { p_quiz_id: string }; Returns: Json }
      quiz_payload: {
        Args: { p_item_id: string; p_mode: string }
        Returns: Json
      }
      quiz_reveal: { Args: { p_quiz_id: string }; Returns: boolean }
      quiz_section_key: {
        Args: { p_quiz_id: string; p_title: string }
        Returns: string
      }
      quiz_settings_clean: { Args: { p_settings: Json }; Returns: Json }
      quiz_setup_json: { Args: { p_item_id: string }; Returns: Json }
      quiz_stats: { Args: { p_quiz_id: string }; Returns: Json }
      quiz_text_array: { Args: { p_value: Json }; Returns: string[] }
      readable_content_objects: {
        Args: { p_paths: string[] }
        Returns: string[]
      }
      readable_exam_assets: {
        Args: { p_paths: string[]; p_secret: string; p_session_id: string }
        Returns: string[]
      }
      record_view: {
        Args: { p_item_id?: string; p_space_id: string }
        Returns: undefined
      }
      register_asset: {
        Args: { p_asset: Json; p_space_id: string }
        Returns: Json
      }
      remove_quiz_paper: { Args: { p_item_id: string }; Returns: Json }
      remove_space_member: {
        Args: { p_space_id: string; p_user_id: string }
        Returns: undefined
      }
      remove_wallpaper: { Args: { p_id: string }; Returns: Json }
      rename_asset: {
        Args: { p_asset_id: string; p_name: string }
        Returns: Json
      }
      reorder_items: {
        Args: { p_ids: string[]; p_space_id: string }
        Returns: undefined
      }
      reorder_questions: {
        Args: { p_ids: string[]; p_section_id: string }
        Returns: undefined
      }
      reorder_sections: {
        Args: { p_ids: string[]; p_item_id: string }
        Returns: undefined
      }
      reorder_spaces: { Args: { p_ids: string[] }; Returns: undefined }
      request_backup: { Args: Record<PropertyKey, never>; Returns: Json }
      reset_my_wrong: { Args: { p_quiz_id?: string }; Returns: number }
      restore_admin_ok: { Args: { p_user: string }; Returns: boolean }
      restore_claim: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_email: string
          id: number
          object_key: string
        }[]
      }
      restore_code_cancel: { Args: { p_id: number }; Returns: undefined }
      restore_code_confirm: {
        Args: {
          p_code_hash: string
          p_email: string
          p_id: number
          p_user: string
        }
        Returns: Json
      }
      restore_code_create: {
        Args: {
          p_code_hash: string
          p_email: string
          p_object_key: string
          p_size_bytes: number
          p_user: string
        }
        Returns: Json
      }
      restore_finish: {
        Args: { p_error: string; p_id: number; p_ok: boolean; p_safety: string }
        Returns: undefined
      }
      restore_item: {
        Args: { p_item_id: string; p_new_slug?: string }
        Returns: Json
      }
      restore_list: { Args: { p_limit?: number }; Returns: Json }
      restore_log: {
        Args: {
          p_email: string
          p_key: string
          p_safety: string
          p_size_bytes: number
        }
        Returns: undefined
      }
      restore_space: {
        Args: { p_new_slug?: string; p_space_id: string }
        Returns: Json
      }
      restore_sweep: { Args: Record<PropertyKey, never>; Returns: undefined }
      revoke_invite: { Args: { p_code: string }; Returns: undefined }
      save_lesson: {
        Args: { p_item_id: string; p_lesson: Json }
        Returns: Json
      }
      save_lesson_core: {
        Args: { p_item_id: string; p_lesson: Json }
        Returns: Json
      }
      save_lesson_progress: {
        Args: { p_completed?: boolean; p_item_id: string; p_position: Json }
        Returns: Json
      }
      save_link_item: {
        Args: { p_data: Json; p_item_id: string; p_space_id: string }
        Returns: string
      }
      save_question: { Args: { p_question: Json }; Returns: string }
      save_quiz_settings: {
        Args: { p_item_id: string; p_settings: Json }
        Returns: Json
      }
      save_section: {
        Args: { p_item_id: string; p_section: Json }
        Returns: string
      }
      search_content: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_q: string
          p_space_id?: string
          p_types?: string[]
        }
        Returns: Json
      }
      search_excerpt: {
        Args: {
          p_heading: boolean
          p_terms: string[]
          p_text: string
          p_width: number
        }
        Returns: Json
      }
      search_lesson_text: { Args: { p_body: string }; Returns: string }
      search_lesson_tsv: { Args: { p_text: string }; Returns: unknown }
      search_normalize: { Args: { p: string }; Returns: string }
      search_space_visible: { Args: { p_space_id: string }; Returns: boolean }
      search_strip_md: { Args: { p: string }; Returns: string }
      set_item_file: {
        Args: { p_file: Json; p_item_id: string }
        Returns: Json
      }
      set_question_tags: {
        Args: { p_add: string[]; p_ids: string[]; p_remove: string[] }
        Returns: number
      }
      set_space_member_role: {
        Args: { p_role: string; p_space_id: string; p_user_id: string }
        Returns: undefined
      }
      set_space_password: {
        Args: { p_password: string; p_space_id: string }
        Returns: number
      }
      set_wallpaper_prefs: {
        Args: { p_active_id: string; p_blur: number; p_cover: number }
        Returns: Json
      }
      site_view_top: {
        Args: { p_days?: number; p_limit?: number }
        Returns: Json
      }
      space_access: { Args: { p_slug: string }; Returns: Json }
      space_has_password: { Args: { p_space_id: string }; Returns: boolean }
      space_live: { Args: { p_space_id: string }; Returns: boolean }
      space_view_stats: {
        Args: { p_days?: number; p_space_id: string }
        Returns: Json
      }
      srs_quiz_visible: { Args: { p_quiz_id: string }; Returns: boolean }
      start_exam: { Args: { p_payload: Json }; Returns: Json }
      storage_gc_max_attempts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      submit_attempt: { Args: { p_payload: Json }; Returns: Json }
      submit_exam: { Args: { p_payload: Json }; Returns: Json }
      toggle_flag: {
        Args: { p_flagged?: boolean; p_question_id: string }
        Returns: boolean
      }
      touch_last_seen: { Args: Record<PropertyKey, never>; Returns: undefined }
      trash_item: { Args: { p_item_id: string }; Returns: string }
      trash_purge_item_core: { Args: { p_item_id: string }; Returns: string[] }
      trash_purge_space_core: {
        Args: { p_space_id: string }
        Returns: string[]
      }
      trash_retention: { Args: Record<PropertyKey, never>; Returns: string }
      trash_space: { Args: { p_space_id: string }; Returns: string }
      undo_import_run: {
        Args: { p_force?: boolean; p_run_id: string }
        Returns: Json
      }
      unlock_space: {
        Args: { p_password: string; p_space_id: string }
        Returns: Json
      }
      user_progress: { Args: { p_user_id: string }; Returns: Json }
      valid_file_path: { Args: { p_path: string }; Returns: boolean }
      view_bump: {
        Args: {
          p_day: string
          p_item_key: string
          p_space_id: string
          p_views: number
          p_visitors: number
        }
        Returns: undefined
      }
      view_client_ip: { Args: { p_headers: Json }; Returns: string }
      view_ip_cap: { Args: Record<PropertyKey, never>; Returns: number }
      view_ip_internal: { Args: { p: unknown }; Returns: boolean }
      view_is_bot: { Args: { p_ua: string }; Returns: boolean }
      view_no_ip_cap: { Args: Record<PropertyKey, never>; Returns: number }
      view_parse_ip: { Args: { p: string }; Returns: unknown }
      view_space_day_cap: { Args: Record<PropertyKey, never>; Returns: number }
      view_space_key: { Args: Record<PropertyKey, never>; Returns: string }
      view_visitor_key: { Args: Record<PropertyKey, never>; Returns: string }
      wallpaper_path_owner: { Args: { p_path: string }; Returns: string }
      wallpaper_require_account: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      wallpaper_state: { Args: { p_user: string }; Returns: Json }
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
