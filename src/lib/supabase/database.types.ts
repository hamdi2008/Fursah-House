export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      admin_activity: {
        Row: {
          action: string;
          admin_id: string;
          at: string;
          id: string;
          internal_note: string | null;
          outcome: string | null;
          reason: string | null;
          seq: number;
          target_id: string | null;
          target_label: string | null;
          target_type: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_id: string;
          at?: string;
          id?: string;
          internal_note?: string | null;
          outcome?: string | null;
          reason?: string | null;
          seq?: never;
          target_id?: string | null;
          target_label?: string | null;
          target_type?: string | null;
        };
        Update: {
          action?: string;
          admin_id?: string;
          at?: string;
          id?: string;
          internal_note?: string | null;
          outcome?: string | null;
          reason?: string | null;
          seq?: never;
          target_id?: string | null;
          target_label?: string | null;
          target_type?: string | null;
        };
        Relationships: [];
      };
      appeal_events: {
        Row: {
          appeal_id: string;
          at: string;
          id: string;
          kind: string;
          note: string | null;
        };
        ComputedFields: never;
        Insert: {
          appeal_id: string;
          at?: string;
          id?: string;
          kind: string;
          note?: string | null;
        };
        Update: {
          appeal_id?: string;
          at?: string;
          id?: string;
          kind?: string;
          note?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "appeal_events_appeal_id_fkey";
            columns: ["appeal_id"];
            isOneToOne: false;
            referencedRelation: "appeals";
            referencedColumns: ["id"];
          },
        ];
      };
      appeals: {
        Row: {
          created_at: string;
          decision_id: string;
          explanation: string;
          final_decision_id: string | null;
          final_reason: string | null;
          founder_id: string;
          id: string;
          kind: string;
          number: number;
          status: string;
          target_id: string;
          target_type: string;
          updated_at: string;
          via: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decision_id: string;
          explanation: string;
          final_decision_id?: string | null;
          final_reason?: string | null;
          founder_id: string;
          id?: string;
          kind?: string;
          number?: never;
          status?: string;
          target_id: string;
          target_type: string;
          updated_at?: string;
          via: string;
        };
        Update: {
          created_at?: string;
          decision_id?: string;
          explanation?: string;
          final_decision_id?: string | null;
          final_reason?: string | null;
          founder_id?: string;
          id?: string;
          kind?: string;
          number?: never;
          status?: string;
          target_id?: string;
          target_type?: string;
          updated_at?: string;
          via?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appeals_decision_id_fkey";
            columns: ["decision_id"];
            isOneToOne: false;
            referencedRelation: "moderation_decisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeals_final_decision_id_fkey";
            columns: ["final_decision_id"];
            isOneToOne: false;
            referencedRelation: "moderation_decisions";
            referencedColumns: ["id"];
          },
        ];
      };
      founder_profile_drafts: {
        Row: {
          bio: string;
          founder_id: string;
          links: NonNullable<Json>;
          location: string;
          name: string;
          photo_path: string | null;
          social_url: string;
          updated_at: string;
          version: number;
          website_url: string;
        };
        ComputedFields: never;
        Insert: {
          bio?: string;
          founder_id: string;
          links?: NonNullable<Json>;
          location?: string;
          name?: string;
          photo_path?: string | null;
          social_url?: string;
          updated_at?: string;
          version?: number;
          website_url?: string;
        };
        Update: {
          bio?: string;
          founder_id?: string;
          links?: NonNullable<Json>;
          location?: string;
          name?: string;
          photo_path?: string | null;
          social_url?: string;
          updated_at?: string;
          version?: number;
          website_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founder_profile_drafts_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: true;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "founder_profile_drafts_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: true;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
      founder_profile_revisions: {
        Row: {
          bio: string;
          founder_id: string;
          id: string;
          links: NonNullable<Json>;
          location: string;
          name: string;
          photo_path: string | null;
          published_at: string;
          social_url: string;
          website_url: string;
        };
        ComputedFields: never;
        Insert: {
          bio: string;
          founder_id: string;
          id?: string;
          links?: NonNullable<Json>;
          location: string;
          name: string;
          photo_path?: string | null;
          published_at?: string;
          social_url: string;
          website_url: string;
        };
        Update: {
          bio?: string;
          founder_id?: string;
          id?: string;
          links?: NonNullable<Json>;
          location?: string;
          name?: string;
          photo_path?: string | null;
          published_at?: string;
          social_url?: string;
          website_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founder_profile_revisions_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "founder_profile_revisions_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
      founders: {
        Row: {
          account_status: string;
          avatar_tone: number;
          created_at: string;
          deletion_requested_at: string | null;
          email_verified_at: string | null;
          first_published_at: string | null;
          id: string;
          onboarding_opportunity_id: string | null;
          onboarding_path: string | null;
          onboarding_project_id: string | null;
          onboarding_step: number;
          presence_hidden: boolean;
          published_profile_revision_id: string | null;
          slug: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_status?: string;
          avatar_tone?: number;
          created_at?: string;
          deletion_requested_at?: string | null;
          email_verified_at?: string | null;
          first_published_at?: string | null;
          id: string;
          onboarding_opportunity_id?: string | null;
          onboarding_path?: string | null;
          onboarding_project_id?: string | null;
          onboarding_step?: number;
          presence_hidden?: boolean;
          published_profile_revision_id?: string | null;
          slug?: string | null;
          updated_at?: string;
        };
        Update: {
          account_status?: string;
          avatar_tone?: number;
          created_at?: string;
          deletion_requested_at?: string | null;
          email_verified_at?: string | null;
          first_published_at?: string | null;
          id?: string;
          onboarding_opportunity_id?: string | null;
          onboarding_path?: string | null;
          onboarding_project_id?: string | null;
          onboarding_step?: number;
          presence_hidden?: boolean;
          published_profile_revision_id?: string | null;
          slug?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "founders_onboarding_opportunity_fk";
            columns: ["onboarding_opportunity_id", "id"];
            isOneToOne: false;
            referencedRelation: "opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "founders_onboarding_opportunity_fk";
            columns: ["onboarding_opportunity_id", "id"];
            isOneToOne: false;
            referencedRelation: "public_opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "founders_onboarding_project_fk";
            columns: ["onboarding_project_id", "id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "founders_onboarding_project_fk";
            columns: ["onboarding_project_id", "id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "founders_published_profile_revision_fk";
            columns: ["published_profile_revision_id"];
            isOneToOne: false;
            referencedRelation: "founder_profile_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_decisions: {
        Row: {
          action: string;
          admin_id: string;
          affected_revision_id: string | null;
          appeal_id: string | null;
          created_at: string;
          founder_id: string;
          founder_reason: string;
          hold_id: string | null;
          id: string;
          internal_note: string | null;
          report_id: string | null;
          reverses_decision_id: string | null;
          seq: number;
          target_id: string;
          target_label: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          admin_id: string;
          affected_revision_id?: string | null;
          appeal_id?: string | null;
          created_at?: string;
          founder_id: string;
          founder_reason: string;
          hold_id?: string | null;
          id?: string;
          internal_note?: string | null;
          report_id?: string | null;
          reverses_decision_id?: string | null;
          seq?: never;
          target_id: string;
          target_label: string;
          target_type: string;
        };
        Update: {
          action?: string;
          admin_id?: string;
          affected_revision_id?: string | null;
          appeal_id?: string | null;
          created_at?: string;
          founder_id?: string;
          founder_reason?: string;
          hold_id?: string | null;
          id?: string;
          internal_note?: string | null;
          report_id?: string | null;
          reverses_decision_id?: string | null;
          seq?: never;
          target_id?: string;
          target_label?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_decisions_reverses_decision_id_fkey";
            columns: ["reverses_decision_id"];
            isOneToOne: false;
            referencedRelation: "moderation_decisions";
            referencedColumns: ["id"];
          },
        ];
      };
      moderation_state: {
        Row: {
          last_decision_id: string;
          last_decision_seq: number;
          removed: boolean;
          target_id: string;
          target_type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          last_decision_id: string;
          last_decision_seq: number;
          removed?: boolean;
          target_id: string;
          target_type: string;
          updated_at?: string;
        };
        Update: {
          last_decision_id?: string;
          last_decision_seq?: number;
          removed?: boolean;
          target_id?: string;
          target_type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moderation_state_last_decision_id_fkey";
            columns: ["last_decision_id"];
            isOneToOne: false;
            referencedRelation: "moderation_decisions";
            referencedColumns: ["id"];
          },
        ];
      };
      opportunities: {
        Row: {
          created_at: string;
          first_published_at: string | null;
          founder_id: string;
          id: string;
          publication: string;
          published_revision_id: string | null;
          slug: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_published_at?: string | null;
          founder_id: string;
          id?: string;
          publication?: string;
          published_revision_id?: string | null;
          slug?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_published_at?: string | null;
          founder_id?: string;
          id?: string;
          publication?: string;
          published_revision_id?: string | null;
          slug?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "opportunities_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opportunities_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opportunities_published_revision_fk";
            columns: ["published_revision_id"];
            isOneToOne: false;
            referencedRelation: "opportunity_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      opportunity_daily_stats: {
        Row: {
          day: string;
          opportunity_id: string;
          respond_clicks: number;
          views: number;
          visitors: number;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          opportunity_id: string;
          respond_clicks?: number;
          views?: number;
          visitors?: number;
        };
        Update: {
          day?: string;
          opportunity_id?: string;
          respond_clicks?: number;
          views?: number;
          visitors?: number;
        };
        Relationships: [
          {
            foreignKeyName: "opportunity_daily_stats_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "opportunities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opportunity_daily_stats_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "public_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      opportunity_drafts: {
        Row: {
          category: string | null;
          compensation: string | null;
          deadline: string | null;
          founder_id: string;
          gain: string;
          involve: string;
          location_text: string;
          location_type: string | null;
          opportunity_id: string;
          project_id: string | null;
          response_destination: string;
          response_label: string;
          response_type: string;
          title: string;
          updated_at: string;
          version: number;
          what: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          compensation?: string | null;
          deadline?: string | null;
          founder_id: string;
          gain?: string;
          involve?: string;
          location_text?: string;
          location_type?: string | null;
          opportunity_id: string;
          project_id?: string | null;
          response_destination?: string;
          response_label?: string;
          response_type?: string;
          title?: string;
          updated_at?: string;
          version?: number;
          what?: string;
        };
        Update: {
          category?: string | null;
          compensation?: string | null;
          deadline?: string | null;
          founder_id?: string;
          gain?: string;
          involve?: string;
          location_text?: string;
          location_type?: string | null;
          opportunity_id?: string;
          project_id?: string | null;
          response_destination?: string;
          response_label?: string;
          response_type?: string;
          title?: string;
          updated_at?: string;
          version?: number;
          what?: string;
        };
        Relationships: [
          {
            foreignKeyName: "opportunity_drafts_opportunity_id_founder_id_fkey";
            columns: ["opportunity_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_drafts_opportunity_id_founder_id_fkey";
            columns: ["opportunity_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_drafts_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_drafts_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id", "founder_id"];
          },
        ];
      };
      opportunity_revisions: {
        Row: {
          category: string;
          compensation: string;
          deadline: string | null;
          founder_id: string;
          gain: string;
          id: string;
          involve: string;
          location_text: string;
          location_type: string | null;
          opportunity_id: string;
          project_id: string | null;
          published_at: string;
          response_destination: string;
          response_label: string;
          response_type: string;
          title: string;
          what: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          compensation: string;
          deadline?: string | null;
          founder_id: string;
          gain: string;
          id?: string;
          involve: string;
          location_text: string;
          location_type?: string | null;
          opportunity_id: string;
          project_id?: string | null;
          published_at?: string;
          response_destination: string;
          response_label?: string;
          response_type: string;
          title: string;
          what: string;
        };
        Update: {
          category?: string;
          compensation?: string;
          deadline?: string | null;
          founder_id?: string;
          gain?: string;
          id?: string;
          involve?: string;
          location_text?: string;
          location_type?: string | null;
          opportunity_id?: string;
          project_id?: string | null;
          published_at?: string;
          response_destination?: string;
          response_label?: string;
          response_type?: string;
          title?: string;
          what?: string;
        };
        Relationships: [
          {
            foreignKeyName: "opportunity_revisions_opportunity_id_founder_id_fkey";
            columns: ["opportunity_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_revisions_opportunity_id_founder_id_fkey";
            columns: ["opportunity_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_opportunities";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_revisions_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "opportunity_revisions_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id", "founder_id"];
          },
        ];
      };
      page_daily_stats: {
        Row: {
          day: string;
          founder_id: string;
          project_id: string | null;
          views: number;
          visitors: number;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          founder_id: string;
          project_id?: string | null;
          views?: number;
          visitors?: number;
        };
        Update: {
          day?: string;
          founder_id?: string;
          project_id?: string | null;
          views?: number;
          visitors?: number;
        };
        Relationships: [
          {
            foreignKeyName: "page_daily_stats_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_daily_stats_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_daily_stats_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_daily_stats_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "public_opportunities";
            referencedColumns: ["project_id"];
          },
          {
            foreignKeyName: "page_daily_stats_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_drafts: {
        Row: {
          about: string;
          category: string;
          founder_id: string;
          location: string;
          logo_path: string | null;
          name: string;
          project_id: string;
          short_description: string;
          stage: string | null;
          updated_at: string;
          version: number;
          website_url: string;
        };
        ComputedFields: never;
        Insert: {
          about?: string;
          category?: string;
          founder_id: string;
          location?: string;
          logo_path?: string | null;
          name?: string;
          project_id: string;
          short_description?: string;
          stage?: string | null;
          updated_at?: string;
          version?: number;
          website_url?: string;
        };
        Update: {
          about?: string;
          category?: string;
          founder_id?: string;
          location?: string;
          logo_path?: string | null;
          name?: string;
          project_id?: string;
          short_description?: string;
          stage?: string | null;
          updated_at?: string;
          version?: number;
          website_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_drafts_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "project_drafts_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id", "founder_id"];
          },
        ];
      };
      project_revisions: {
        Row: {
          about: string;
          category: string;
          founder_id: string;
          id: string;
          location: string;
          logo_path: string | null;
          name: string;
          project_id: string;
          published_at: string;
          short_description: string;
          stage: string;
          website_url: string;
        };
        ComputedFields: never;
        Insert: {
          about: string;
          category: string;
          founder_id: string;
          id?: string;
          location: string;
          logo_path?: string | null;
          name: string;
          project_id: string;
          published_at?: string;
          short_description: string;
          stage: string;
          website_url: string;
        };
        Update: {
          about?: string;
          category?: string;
          founder_id?: string;
          id?: string;
          location?: string;
          logo_path?: string | null;
          name?: string;
          project_id?: string;
          published_at?: string;
          short_description?: string;
          stage?: string;
          website_url?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_revisions_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "founder_id"];
          },
          {
            foreignKeyName: "project_revisions_project_id_founder_id_fkey";
            columns: ["project_id", "founder_id"];
            isOneToOne: false;
            referencedRelation: "public_projects";
            referencedColumns: ["id", "founder_id"];
          },
        ];
      };
      projects: {
        Row: {
          created_at: string;
          first_published_at: string | null;
          founder_id: string;
          id: string;
          publication: string;
          published_revision_id: string | null;
          slug: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_published_at?: string | null;
          founder_id: string;
          id?: string;
          publication?: string;
          published_revision_id?: string | null;
          slug?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_published_at?: string | null;
          founder_id?: string;
          id?: string;
          publication?: string;
          published_revision_id?: string | null;
          slug?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_published_revision_fk";
            columns: ["published_revision_id"];
            isOneToOne: false;
            referencedRelation: "project_revisions";
            referencedColumns: ["id"];
          },
        ];
      };
      publishing_holds: {
        Row: {
          created_at: string;
          founder_id: string;
          id: string;
          reason_code: string;
          resolved_at: string | null;
          resolved_by: string | null;
          revision_id: string;
          status: string;
          target_id: string;
          target_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          founder_id: string;
          id?: string;
          reason_code: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          revision_id: string;
          status?: string;
          target_id: string;
          target_type: string;
        };
        Update: {
          created_at?: string;
          founder_id?: string;
          id?: string;
          reason_code?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
          revision_id?: string;
          status?: string;
          target_id?: string;
          target_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "publishing_holds_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "publishing_holds_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
      report_events: {
        Row: {
          admin_id: string | null;
          at: string;
          from_status: string | null;
          id: string;
          kind: string;
          note: string | null;
          report_id: string;
          to_status: string | null;
        };
        ComputedFields: never;
        Insert: {
          admin_id?: string | null;
          at?: string;
          from_status?: string | null;
          id?: string;
          kind: string;
          note?: string | null;
          report_id: string;
          to_status?: string | null;
        };
        Update: {
          admin_id?: string | null;
          at?: string;
          from_status?: string | null;
          id?: string;
          kind?: string;
          note?: string | null;
          report_id?: string;
          to_status?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "report_events_report_id_fkey";
            columns: ["report_id"];
            isOneToOne: false;
            referencedRelation: "reports";
            referencedColumns: ["id"];
          },
        ];
      };
      reports: {
        Row: {
          created_at: string;
          details: string | null;
          fingerprint_hash: string | null;
          founder_id: string | null;
          id: string;
          important: boolean;
          last_reported_at: string;
          merged_count: number;
          number: number;
          reason: string;
          source: string;
          status: string;
          target_id: string;
          target_type: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          fingerprint_hash?: string | null;
          founder_id?: string | null;
          id?: string;
          important?: boolean;
          last_reported_at?: string;
          merged_count?: number;
          number?: never;
          reason: string;
          source?: string;
          status?: string;
          target_id: string;
          target_type: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          fingerprint_hash?: string | null;
          founder_id?: string | null;
          id?: string;
          important?: boolean;
          last_reported_at?: string;
          merged_count?: number;
          number?: never;
          reason?: string;
          source?: string;
          status?: string;
          target_id?: string;
          target_type?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reports_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      public_founders: {
        Row: {
          avatar_tone: number;
          bio: string;
          first_published_at: string | null;
          id: string;
          links: NonNullable<Json>;
          location: string;
          name: string;
          photo_path: string | null;
          search_text: string | null;
          slug: string | null;
          social_url: string;
          website_url: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      public_opportunities: {
        Row: {
          category: string;
          compensation: string;
          deadline: string | null;
          first_published_at: string | null;
          founder_avatar_tone: number;
          founder_id: string;
          founder_name: string;
          founder_slug: string | null;
          gain: string;
          id: string;
          involve: string;
          location_text: string;
          location_type: string | null;
          project_id: string | null;
          project_name: string | null;
          project_short_description: string | null;
          project_slug: string | null;
          project_stage: string | null;
          response_destination: string | null;
          response_label: string;
          response_type: string;
          search_text: string | null;
          slug: string | null;
          status: string;
          title: string;
          what: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "opportunities_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opportunities_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
      public_projects: {
        Row: {
          about: string;
          category: string;
          first_published_at: string | null;
          founder_avatar_tone: number;
          founder_id: string;
          founder_name: string;
          founder_slug: string | null;
          id: string;
          location: string;
          logo_path: string | null;
          name: string;
          search_text: string | null;
          short_description: string;
          slug: string | null;
          stage: string;
          website_url: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "projects_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "founders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_founder_id_fkey";
            columns: ["founder_id"];
            isOneToOne: false;
            referencedRelation: "public_founders";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      admin_appeal_start_review: { Args: { p_appeal: string }; Returns: undefined };
      admin_create_invitation: {
        Args: { p_days: number; p_email: string; p_max_uses: number; p_note: string };
        Returns: string;
      };
      admin_decide: {
        Args: {
          p_action: string;
          p_internal_note: string;
          p_reason: string;
          p_report_id: string;
          p_resolve_report: boolean;
          p_target_id: string;
          p_target_type: string;
        };
        Returns: string;
      };
      admin_draft_titles: {
        Args: Record<PropertyKey, never>;
        Returns: {
          founder_id: string;
          id: string;
          kind: string;
          title: string;
          updated_at: string;
        }[];
      };
      admin_founder_accounts: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          email: string;
          id: string;
          last_sign_in_at: string;
        }[];
      };
      admin_invitations: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          email: string;
          expires_at: string;
          hint: string;
          id: string;
          max_uses: number;
          note: string;
          revoked_at: string;
          uses: number;
        }[];
      };
      admin_membership: { Args: Record<PropertyKey, never>; Returns: boolean };
      admin_metrics: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_record_event: { Args: { p_action: string }; Returns: undefined };
      admin_registration: { Args: Record<PropertyKey, never>; Returns: string };
      admin_resolve_appeal: {
        Args: { p_appeal: string; p_internal_note: string; p_outcome: string; p_reason: string };
        Returns: undefined;
      };
      admin_revoke_invitation: { Args: { p_id: string }; Returns: undefined };
      admin_set_registration: { Args: { p_mode: string }; Returns: undefined };
      admin_set_report_status: {
        Args: { p_reason: string; p_report_id: string; p_status: string };
        Returns: undefined;
      };
      admin_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          alert_mode: string;
          daily_summary: boolean;
          hold_suspicious_links: boolean;
          merge_duplicate_reports: boolean;
        }[];
      };
      admin_update_settings: {
        Args: {
          p_alert_mode: string;
          p_daily_summary: boolean;
          p_hold_suspicious_links: boolean;
          p_merge_duplicate_reports: boolean;
        };
        Returns: undefined;
      };
      check_invitation: { Args: { p_code: string; p_email: string }; Returns: string };
      check_rate_limit: { Args: { p_action: string; p_subject: string }; Returns: boolean };
      choose_onboarding_path: {
        Args: { p_path: string };
        Returns: {
          opportunity_id: string;
          project_id: string;
        }[];
      };
      confirm_response_email: { Args: { p_token_hash: string }; Returns: string };
      create_opportunity_draft: { Args: { p_project_id: string }; Returns: string };
      create_project_draft: { Args: Record<PropertyKey, never>; Returns: string };
      delete_draft: { Args: { p_id: string; p_kind: string }; Returns: undefined };
      deletions_due: { Args: Record<PropertyKey, never>; Returns: string[] };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      link_appeal_view: { Args: { p_decision: string }; Returns: Json };
      link_submit_appeal: {
        Args: { p_decision: string; p_explanation: string; p_kind?: string };
        Returns: number;
      };
      my_appeal_view: { Args: { p_decision: string }; Returns: Json };
      my_deletion_date: { Args: Record<PropertyKey, never>; Returns: string };
      my_holds: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          revision_id: string;
          target_id: string;
          target_type: string;
        }[];
      };
      my_moderation: {
        Args: Record<PropertyKey, never>;
        Returns: {
          action: string;
          appeal_status: string;
          decided_at: string;
          decision_id: string;
          label: string;
          reason: string;
          target_id: string;
          target_type: string;
        }[];
      };
      my_verified_response_emails: { Args: Record<PropertyKey, never>; Returns: string[] };
      outbox_claim: {
        Args: { p_limit: number };
        Returns: {
          attempts: number;
          created_at: string;
          id: string;
          payload: Json;
          template: string;
          to_admin: boolean;
          to_email: string;
        }[];
      };
      outbox_complete: {
        Args: { p_error: string; p_id: string; p_ok: boolean };
        Returns: undefined;
      };
      outbox_enqueue_daily_summary: { Args: Record<PropertyKey, never>; Returns: boolean };
      publish_first: {
        Args: { p_opportunity_id: string; p_project_id: string };
        Returns: {
          founder_slug: string;
          held: boolean;
          opportunity_slug: string;
          project_slug: string;
        }[];
      };
      publish_opportunity: { Args: { p_opportunity_id: string }; Returns: Json };
      publish_profile: { Args: Record<PropertyKey, never>; Returns: Json };
      publish_project: { Args: { p_project_id: string }; Returns: Json };
      purge_founder: { Args: { p_founder: string }; Returns: boolean };
      purge_old_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      purge_page_visitors: { Args: Record<PropertyKey, never>; Returns: number };
      record_email_verification: { Args: Record<PropertyKey, never>; Returns: string };
      record_page_event: {
        Args: { p_id: string; p_kind: string; p_type: string; p_viewer: string; p_visitor: string };
        Returns: undefined;
      };
      registration_open: { Args: Record<PropertyKey, never>; Returns: boolean };
      request_response_email_verification: {
        Args: { p_email: string; p_token_hash: string };
        Returns: string;
      };
      run_retention: { Args: Record<PropertyKey, never>; Returns: Json };
      save_opportunity_draft: {
        Args: {
          p_category: string;
          p_compensation: string;
          p_deadline: string;
          p_expected_version: number;
          p_gain: string;
          p_involve: string;
          p_location_text: string;
          p_location_type: string;
          p_opportunity_id: string;
          p_project_id: string;
          p_response_destination: string;
          p_response_label?: string;
          p_response_type: string;
          p_title: string;
          p_what: string;
        };
        Returns: {
          updated_at: string;
          version: number;
        }[];
      };
      save_profile_draft: {
        Args: {
          p_bio: string;
          p_expected_version: number;
          p_links?: Json;
          p_location: string;
          p_name: string;
          p_social_url: string;
          p_website_url: string;
        };
        Returns: {
          updated_at: string;
          version: number;
        }[];
      };
      save_project_draft: {
        Args: {
          p_about: string;
          p_category: string;
          p_expected_version: number;
          p_location: string;
          p_name: string;
          p_project_id: string;
          p_short_description: string;
          p_stage: string;
          p_website_url: string;
        };
        Returns: {
          updated_at: string;
          version: number;
        }[];
      };
      set_deletion_requested: { Args: { p_requested: boolean }; Returns: undefined };
      set_onboarding_step: { Args: { p_step: number }; Returns: undefined };
      set_opportunity_status: { Args: { p_id: string; p_status: string }; Returns: undefined };
      set_presence_hidden: { Args: { p_hidden: boolean }; Returns: undefined };
      set_profile_photo: { Args: { p_path: string }; Returns: undefined };
      set_project_logo: { Args: { p_path: string; p_project_id: string }; Returns: undefined };
      submit_appeal: {
        Args: { p_decision: string; p_explanation: string; p_kind?: string };
        Returns: number;
      };
      submit_report: {
        Args: {
          p_details: string;
          p_fingerprint: string;
          p_reason: string;
          p_target_id: string;
          p_target_type: string;
        };
        Returns: string;
      };
      unpublish_item: { Args: { p_id: string; p_kind: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
