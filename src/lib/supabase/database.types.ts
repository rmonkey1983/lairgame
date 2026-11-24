export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      authoritative_game_packages: {
        Row: {
          contract_version: string
          created_at: string
          decisive_dimension: string | null
          evidence_catalog: Json | null
          evidence_catalog_fingerprint: string | null
          fragment_graph_ref: string | null
          game_id: string
          id: string
          investigation_pair_ref: string | null
          mission_blueprint_snapshot: Json | null
          package_fingerprint: string
          package_snapshot: Json | null
          policy_versions: Json
          release_plan_ref: string | null
          resilient_evidence_plan_ref: string | null
          role_assignment_ref: string | null
          scenario_version_id: string | null
          selected_candidate_ref: string | null
          sequence: number
          source_kind: string
          source_lineage: Json | null
          status: string
          table_distribution_ref: string | null
        }
        Insert: {
          contract_version?: string
          created_at?: string
          decisive_dimension?: string | null
          evidence_catalog?: Json | null
          evidence_catalog_fingerprint?: string | null
          fragment_graph_ref?: string | null
          game_id: string
          id?: string
          investigation_pair_ref?: string | null
          mission_blueprint_snapshot?: Json | null
          package_fingerprint: string
          package_snapshot?: Json | null
          policy_versions: Json
          release_plan_ref?: string | null
          resilient_evidence_plan_ref?: string | null
          role_assignment_ref?: string | null
          scenario_version_id?: string | null
          selected_candidate_ref?: string | null
          sequence: number
          source_kind?: string
          source_lineage?: Json | null
          status?: string
          table_distribution_ref?: string | null
        }
        Update: {
          contract_version?: string
          created_at?: string
          decisive_dimension?: string | null
          evidence_catalog?: Json | null
          evidence_catalog_fingerprint?: string | null
          fragment_graph_ref?: string | null
          game_id?: string
          id?: string
          investigation_pair_ref?: string | null
          mission_blueprint_snapshot?: Json | null
          package_fingerprint?: string
          package_snapshot?: Json | null
          policy_versions?: Json
          release_plan_ref?: string | null
          resilient_evidence_plan_ref?: string | null
          role_assignment_ref?: string | null
          scenario_version_id?: string | null
          selected_candidate_ref?: string | null
          sequence?: number
          source_kind?: string
          source_lineage?: Json | null
          status?: string
          table_distribution_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "authoritative_game_packages_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: true
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "authoritative_game_packages_scenario_version_id_fkey"
            columns: ["scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      bbl_scenario_evidence_release_commands: {
        Row: {
          command_id: string
          created_at: string
          delivered_count: number
          game_id: string
          narrative_phase: string
        }
        Insert: {
          command_id: string
          created_at?: string
          delivered_count: number
          game_id: string
          narrative_phase: string
        }
        Update: {
          command_id?: string
          created_at?: string
          delivered_count?: number
          game_id?: string
          narrative_phase?: string
        }
        Relationships: [
          {
            foreignKeyName: "bbl_scenario_evidence_release_commands_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_decision_history: {
        Row: {
          created_at: string
          decision_id: string
          decision_type: string
          evidence: Json
          fingerprint: string
          phase: string
          scope: Json
          sequence: number
          session_id: string
          set_fingerprint: string
          severity: string
        }
        Insert: {
          created_at?: string
          decision_id: string
          decision_type: string
          evidence: Json
          fingerprint: string
          phase: string
          scope: Json
          sequence: number
          session_id: string
          set_fingerprint: string
          severity: string
        }
        Update: {
          created_at?: string
          decision_id?: string
          decision_type?: string
          evidence?: Json
          fingerprint?: string
          phase?: string
          scope?: Json
          sequence?: number
          session_id?: string
          set_fingerprint?: string
          severity?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_decision_history_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_events: {
        Row: {
          actor_player_id: string | null
          created_at: string
          event_id: string
          event_type: string
          payload: Json
          phase: string
          sequence: number
          session_id: string
          target_player_id: string | null
        }
        Insert: {
          actor_player_id?: string | null
          created_at?: string
          event_id: string
          event_type: string
          payload: Json
          phase: string
          sequence: number
          session_id: string
          target_player_id?: string | null
        }
        Update: {
          actor_player_id?: string | null
          created_at?: string
          event_id?: string
          event_type?: string
          payload?: Json
          phase?: string
          sequence?: number
          session_id?: string
          target_player_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brain_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_missions: {
        Row: {
          acknowledged_at: string | null
          activated_at: string
          mission_id: string
          mission_type: string
          outcome_at: string | null
          outcome_reason: string | null
          phase: string
          player_id: string
          session_id: string
          source_proposal_id: string
          status: string
          target_player_id: string | null
          target_table_id: string | null
        }
        Insert: {
          acknowledged_at?: string | null
          activated_at?: string
          mission_id: string
          mission_type: string
          outcome_at?: string | null
          outcome_reason?: string | null
          phase: string
          player_id: string
          session_id: string
          source_proposal_id: string
          status: string
          target_player_id?: string | null
          target_table_id?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          activated_at?: string
          mission_id?: string
          mission_type?: string
          outcome_at?: string | null
          outcome_reason?: string | null
          phase?: string
          player_id?: string
          session_id?: string
          source_proposal_id?: string
          status?: string
          target_player_id?: string | null
          target_table_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brain_missions_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brain_missions_session_id_source_proposal_id_fkey"
            columns: ["session_id", "source_proposal_id"]
            isOneToOne: false
            referencedRelation: "brain_regia_proposals"
            referencedColumns: ["session_id", "proposal_id"]
          },
          {
            foreignKeyName: "brain_missions_target_player_id_fkey"
            columns: ["target_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brain_missions_target_table_id_fkey"
            columns: ["target_table_id"]
            isOneToOne: false
            referencedRelation: "game_tables"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_proposal_executions: {
        Row: {
          action: string
          created_at: string
          execution_id: string
          failure_reason: string | null
          finished_at: string | null
          proposal_id: string
          session_id: string
          status: string
        }
        Insert: {
          action: string
          created_at?: string
          execution_id: string
          failure_reason?: string | null
          finished_at?: string | null
          proposal_id: string
          session_id: string
          status: string
        }
        Update: {
          action?: string
          created_at?: string
          execution_id?: string
          failure_reason?: string | null
          finished_at?: string | null
          proposal_id?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_proposal_executions_session_id_proposal_id_fkey"
            columns: ["session_id", "proposal_id"]
            isOneToOne: true
            referencedRelation: "brain_regia_proposals"
            referencedColumns: ["session_id", "proposal_id"]
          },
        ]
      }
      brain_regia_proposals: {
        Row: {
          command_type: string
          control_mode: string
          created_at: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          command_type: string
          control_mode: string
          created_at?: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          command_type?: string
          control_mode?: string
          created_at?: string
          payload?: Json
          proposal_id?: string
          session_id?: string
          source_proposal_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_regia_proposals_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_snapshots: {
        Row: {
          created_at: string
          fingerprint: string
          metrics: Json
          phase: string
          reason: string
          related_entity_id: string | null
          sequence: number
          session_id: string
        }
        Insert: {
          created_at?: string
          fingerprint: string
          metrics: Json
          phase: string
          reason: string
          related_entity_id?: string | null
          sequence: number
          session_id: string
        }
        Update: {
          created_at?: string
          fingerprint?: string
          metrics?: Json
          phase?: string
          reason?: string
          related_entity_id?: string | null
          sequence?: number
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_snapshots_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_suspicion_state: {
        Row: {
          active: boolean
          confidence: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          confidence: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          confidence?: string
          phase?: string
          session_id?: string
          source_player_id?: string
          target_player_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_suspicion_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      brain_trust_state: {
        Row: {
          active: boolean
          level: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          level: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          level?: string
          phase?: string
          session_id?: string
          source_player_id?: string
          target_player_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brain_trust_state_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string
          id: string
          name: string
          starts_at: string | null
          status: string
          updated_at: string
          venue_name: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          venue_name?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          venue_name?: string | null
        }
        Relationships: []
      }
      game_evidence_content: {
        Row: {
          catalog_fingerprint: string
          content_fingerprint: string
          content_version: string
          contract_version: string
          created_at: string
          decisive: boolean | null
          distribution_eligibility: Json | null
          evidence_id: string
          fragment_graph_fingerprint: string
          game_id: string
          presentation_version: string | null
          release_phase: string | null
          source_fingerprint: string
          source_kind: string | null
          source_lineage: Json | null
          structural_strength: string | null
          text: string
        }
        Insert: {
          catalog_fingerprint: string
          content_fingerprint: string
          content_version: string
          contract_version?: string
          created_at?: string
          decisive?: boolean | null
          distribution_eligibility?: Json | null
          evidence_id: string
          fragment_graph_fingerprint: string
          game_id: string
          presentation_version?: string | null
          release_phase?: string | null
          source_fingerprint: string
          source_kind?: string | null
          source_lineage?: Json | null
          structural_strength?: string | null
          text: string
        }
        Update: {
          catalog_fingerprint?: string
          content_fingerprint?: string
          content_version?: string
          contract_version?: string
          created_at?: string
          decisive?: boolean | null
          distribution_eligibility?: Json | null
          evidence_id?: string
          fragment_graph_fingerprint?: string
          game_id?: string
          presentation_version?: string | null
          release_phase?: string | null
          source_fingerprint?: string
          source_kind?: string | null
          source_lineage?: Json | null
          structural_strength?: string | null
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_evidence_content_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      game_final_theories_v2: {
        Row: {
          game_id: string
          revision: number
          submitted_at: string
          updated_at: string
          voter_player_id: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }
        Insert: {
          game_id: string
          revision: number
          submitted_at?: string
          updated_at?: string
          voter_player_id: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }
        Update: {
          game_id?: string
          revision?: number
          submitted_at?: string
          updated_at?: string
          voter_player_id?: string
          what_choice_id?: string
          who_player_id?: string
          why_choice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_final_theories_v2_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_final_theories_v2_game_id_voter_player_id_fkey"
            columns: ["game_id", "voter_player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
          {
            foreignKeyName: "game_final_theories_v2_game_id_who_player_id_fkey"
            columns: ["game_id", "who_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
        ]
      }
      game_final_theory_v2_history: {
        Row: {
          game_id: string
          revision: number
          submitted_at: string
          voter_player_id: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }
        Insert: {
          game_id: string
          revision: number
          submitted_at?: string
          voter_player_id: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }
        Update: {
          game_id?: string
          revision?: number
          submitted_at?: string
          voter_player_id?: string
          what_choice_id?: string
          who_player_id?: string
          why_choice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_final_theory_v2_history_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_final_theory_v2_history_game_id_voter_player_id_fkey"
            columns: ["game_id", "voter_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
          {
            foreignKeyName: "game_final_theory_v2_history_game_id_who_player_id_fkey"
            columns: ["game_id", "who_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
        ]
      }
      game_final_votes: {
        Row: {
          confidence: string | null
          session_id: string
          submitted_at: string
          target_player_id: string
          updated_at: string
          voter_player_id: string
        }
        Insert: {
          confidence?: string | null
          session_id: string
          submitted_at?: string
          target_player_id: string
          updated_at?: string
          voter_player_id: string
        }
        Update: {
          confidence?: string | null
          session_id?: string
          submitted_at?: string
          target_player_id?: string
          updated_at?: string
          voter_player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_final_votes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_final_votes_session_id_target_player_id_fkey"
            columns: ["session_id", "target_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
          {
            foreignKeyName: "game_final_votes_session_id_voter_player_id_fkey"
            columns: ["session_id", "voter_player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["game_id", "id"]
          },
        ]
      }
      game_lifecycle_commands: {
        Row: {
          command_id: string
          created_at: string
          from_lifecycle: string
          game_id: string
          id: string
          staff_member_id: string
          to_lifecycle: string
        }
        Insert: {
          command_id: string
          created_at?: string
          from_lifecycle: string
          game_id: string
          id?: string
          staff_member_id: string
          to_lifecycle: string
        }
        Update: {
          command_id?: string
          created_at?: string
          from_lifecycle?: string
          game_id?: string
          id?: string
          staff_member_id?: string
          to_lifecycle?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_lifecycle_commands_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_lifecycle_commands_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      game_narrative_phase_commands: {
        Row: {
          command_id: string
          created_at: string
          from_phase: string
          game_id: string
          staff_member_id: string
          to_phase: string
        }
        Insert: {
          command_id: string
          created_at?: string
          from_phase: string
          game_id: string
          staff_member_id: string
          to_phase: string
        }
        Update: {
          command_id?: string
          created_at?: string
          from_phase?: string
          game_id?: string
          staff_member_id?: string
          to_phase?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_narrative_phase_commands_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_narrative_phase_commands_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      game_reset_commands: {
        Row: {
          command_id: string
          created_at: string
          game_id: string
          staff_member_id: string
        }
        Insert: {
          command_id: string
          created_at?: string
          game_id: string
          staff_member_id: string
        }
        Update: {
          command_id?: string
          created_at?: string
          game_id?: string
          staff_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_reset_commands_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_reset_commands_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      game_role_acknowledgements: {
        Row: {
          acknowledged_at: string
          game_id: string
          player_id: string
        }
        Insert: {
          acknowledged_at?: string
          game_id: string
          player_id: string
        }
        Update: {
          acknowledged_at?: string
          game_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_role_acknowledgements_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_role_acknowledgements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      game_role_assignment_commands: {
        Row: {
          command_id: string
          created_at: string
          game_id: string
          player_count: number
          staff_member_id: string
        }
        Insert: {
          command_id: string
          created_at?: string
          game_id: string
          player_count: number
          staff_member_id: string
        }
        Update: {
          command_id?: string
          created_at?: string
          game_id?: string
          player_count?: number
          staff_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_role_assignment_commands_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_role_assignment_commands_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      game_role_assignments: {
        Row: {
          assigned_at: string
          game_id: string
          player_id: string
          role: string
        }
        Insert: {
          assigned_at?: string
          game_id: string
          player_id: string
          role: string
        }
        Update: {
          assigned_at?: string
          game_id?: string
          player_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "game_role_assignments_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_role_assignments_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      game_scenario_truth: {
        Row: {
          controlled_lie_ref: string | null
          created_at: string
          decisive_dimension: string | null
          fragment_graph_ref: string | null
          game_id: string
          id: string
          investigation_pair_ref: string | null
          liar_player_id: string
          locked_at: string | null
          publication_fingerprint: string | null
          release_plan_ref: string | null
          resilient_evidence_plan_ref: string | null
          schema_version: string
          source_package_fingerprint: string | null
          source_scenario_version_id: string | null
          source_type: string
          status: string
          table_distribution_ref: string | null
          truth_fingerprint: string
          truth_snapshot: Json
        }
        Insert: {
          controlled_lie_ref?: string | null
          created_at?: string
          decisive_dimension?: string | null
          fragment_graph_ref?: string | null
          game_id: string
          id?: string
          investigation_pair_ref?: string | null
          liar_player_id: string
          locked_at?: string | null
          publication_fingerprint?: string | null
          release_plan_ref?: string | null
          resilient_evidence_plan_ref?: string | null
          schema_version: string
          source_package_fingerprint?: string | null
          source_scenario_version_id?: string | null
          source_type: string
          status?: string
          table_distribution_ref?: string | null
          truth_fingerprint: string
          truth_snapshot: Json
        }
        Update: {
          controlled_lie_ref?: string | null
          created_at?: string
          decisive_dimension?: string | null
          fragment_graph_ref?: string | null
          game_id?: string
          id?: string
          investigation_pair_ref?: string | null
          liar_player_id?: string
          locked_at?: string | null
          publication_fingerprint?: string | null
          release_plan_ref?: string | null
          resilient_evidence_plan_ref?: string | null
          schema_version?: string
          source_package_fingerprint?: string | null
          source_scenario_version_id?: string | null
          source_type?: string
          status?: string
          table_distribution_ref?: string | null
          truth_fingerprint?: string
          truth_snapshot?: Json
        }
        Relationships: [
          {
            foreignKeyName: "game_scenario_truth_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: true
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_scenario_truth_liar_player_id_fkey"
            columns: ["liar_player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "game_scenario_truth_source_scenario_version_id_fkey"
            columns: ["source_scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      game_tables: {
        Row: {
          created_at: string
          game_id: string
          id: string
          label: string | null
          table_number: number
        }
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          label?: string | null
          table_number: number
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          label?: string | null
          table_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "game_tables_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
        ]
      }
      games: {
        Row: {
          code: string
          created_at: string
          event_id: string
          final_vote_locked_at: string | null
          final_vote_contract: string
          id: string
          lifecycle: string
          narrative_phase: string
          reset_enabled: boolean
          scenario_version_id: string | null
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          event_id: string
          final_vote_locked_at?: string | null
          final_vote_contract?: string
          id?: string
          lifecycle?: string
          narrative_phase?: string
          reset_enabled?: boolean
          scenario_version_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          event_id?: string
          final_vote_locked_at?: string | null
          final_vote_contract?: string
          id?: string
          lifecycle?: string
          narrative_phase?: string
          reset_enabled?: boolean
          scenario_version_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "games_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "games_scenario_version_id_fkey"
            columns: ["scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      player_evidence_deliveries: {
        Row: {
          delivered_at: string
          delivered_sequence: number
          evidence_id: string
          fingerprint: string
          game_id: string
          id: string
          player_id: string
          projection_fingerprint: string
        }
        Insert: {
          delivered_at?: string
          delivered_sequence: number
          evidence_id: string
          fingerprint: string
          game_id: string
          id?: string
          player_id: string
          projection_fingerprint: string
        }
        Update: {
          delivered_at?: string
          delivered_sequence?: number
          evidence_id?: string
          fingerprint?: string
          game_id?: string
          id?: string
          player_id?: string
          projection_fingerprint?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_evidence_deliveries_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_evidence_deliveries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "players"
            referencedColumns: ["id"]
          },
        ]
      }
      players: {
        Row: {
          auth_user_id: string
          created_at: string
          game_id: string
          id: string
          nickname: string
          seat_number: number | null
          table_id: string | null
          updated_at: string
        }
        Insert: {
          auth_user_id: string
          created_at?: string
          game_id: string
          id?: string
          nickname: string
          seat_number?: number | null
          table_id?: string | null
          updated_at?: string
        }
        Update: {
          auth_user_id?: string
          created_at?: string
          game_id?: string
          id?: string
          nickname?: string
          seat_number?: number | null
          table_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "players_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "games"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "players_game_id_table_id_fkey"
            columns: ["game_id", "table_id"]
            isOneToOne: false
            referencedRelation: "game_tables"
            referencedColumns: ["game_id", "id"]
          },
        ]
      }
      scenario_table_clues: {
        Row: {
          body: string
          created_at: string
          id: string
          scenario_version_id: string
          table_number: number
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          scenario_version_id: string
          table_number: number
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          scenario_version_id?: string
          table_number?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenario_table_clues_scenario_version_id_fkey"
            columns: ["scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      scenario_table_comparisons: {
        Row: {
          created_at: string
          id: string
          instruction: string
          scenario_version_id: string
          source_table_number: number
          target_table_number: number
        }
        Insert: {
          created_at?: string
          id?: string
          instruction: string
          scenario_version_id: string
          source_table_number: number
          target_table_number: number
        }
        Update: {
          created_at?: string
          id?: string
          instruction?: string
          scenario_version_id?: string
          source_table_number?: number
          target_table_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "scenario_table_comparisons_scenario_version_id_fkey"
            columns: ["scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      scenario_table_pressure_routes: {
        Row: {
          created_at: string
          id: string
          instruction: string
          scenario_version_id: string
          source_table_number: number
          target_table_number: number
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          instruction: string
          scenario_version_id: string
          source_table_number: number
          target_table_number: number
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          instruction?: string
          scenario_version_id?: string
          source_table_number?: number
          target_table_number?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenario_table_pressure_routes_scenario_version_id_fkey"
            columns: ["scenario_version_id"]
            isOneToOne: false
            referencedRelation: "scenario_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      scenario_versions: {
        Row: {
          briefing_body: string
          briefing_title: string
          comparison_body: string
          comparison_title: string
          created_at: string
          discovery_body: string
          discovery_title: string
          id: string
          pressure_body: string
          pressure_title: string
          published_at: string | null
          scenario_id: string
          status: string
          version_number: number
        }
        Insert: {
          briefing_body: string
          briefing_title: string
          comparison_body: string
          comparison_title: string
          created_at?: string
          discovery_body: string
          discovery_title: string
          id?: string
          pressure_body: string
          pressure_title: string
          published_at?: string | null
          scenario_id: string
          status: string
          version_number: number
        }
        Update: {
          briefing_body?: string
          briefing_title?: string
          comparison_body?: string
          comparison_title?: string
          created_at?: string
          discovery_body?: string
          discovery_title?: string
          id?: string
          pressure_body?: string
          pressure_title?: string
          published_at?: string | null
          scenario_id?: string
          status?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "scenario_versions_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      scenarios: {
        Row: {
          created_at: string
          id: string
          slug: string
          title: string
        }
        Insert: {
          created_at?: string
          id?: string
          slug: string
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          slug?: string
          title?: string
        }
        Relationships: []
      }
      staff_members: {
        Row: {
          active: boolean
          auth_user_id: string
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          auth_user_id: string
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          auth_user_id?: string
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_staff_player_profiles: {
        Args: { game_code: string }
        Returns: { exposure_level: string; participation_level: string; player_id: string; social_style: string }[]
      }
      list_player_exclusions: {
        Args: { game_code: string }
        Returns: { excluded_player_id: string }[]
      }
      reject_player_recovery: {
        Args: { request_id: string }
        Returns: { recovery_request_id: string; status: string }[]
      }
      set_player_exclusion: {
        Args: { command_id: string; excluded: boolean; game_code: string; player_id: string }
        Returns: { excluded_player_id: string; is_excluded: boolean }[]
      }
      approve_player_recovery: {
        Args: { request_id: string }
        Returns: { approved_at: string; game_id: string; player_id: string; request_id: string; status: string }[]
      }
      create_player_recovery_challenge: {
        Args: { command_id: string; game_code: string; player_id: string }
        Returns: { challenge_code: string; expires_at: string; game_code: string; nickname: string; player_id: string; request_id: string }[]
      }
      list_player_recovery_requests: {
        Args: { game_code: string }
        Returns: { expires_at: string; nickname: string; player_id: string; request_id: string; requested_at: string | null; seat_number: number; status: string; table_number: number }[]
      }
      request_player_recovery: {
        Args: { challenge_code: string; game_code: string }
        Returns: { expires_at: string; game_code: string; player_id: string; request_id: string; status: string }[]
      }
      complete_game_and_reset: {
        Args: { command_id: string; game_code: string }
        Returns: {
          archive_id: string
          command_id: string
          completed_at: string
          game_code: string
          game_id: string
          lifecycle: string
          narrative_phase: string
          run_number: number
          avatar_paths: string[]
        }[]
      }
      acknowledge_my_mission: {
        Args: { game_code: string; mission_id: string }
        Returns: {
          acknowledged_at: string
          mission_id: string
        }[]
      }
      acknowledge_my_role: {
        Args: { game_code: string }
        Returns: {
          acknowledged_at: string
          game_id: string
        }[]
      }
      append_brain_decision_set: {
        Args: {
          decisions: Json
          phase: string
          session_id: string
          set_fingerprint: string
        }
        Returns: {
          created_at: string
          decision_id: string
          decision_type: string
          evidence: Json
          fingerprint: string
          phase: string
          scope: Json
          sequence: number
          session_id: string
          set_fingerprint: string
          severity: string
        }[]
      }
      append_brain_event: {
        Args: {
          actor_player_id: string
          event_id: string
          event_type: string
          payload: Json
          phase: string
          session_id: string
          target_player_id: string
        }
        Returns: {
          actor_player_id: string
          created_at: string
          event_id: string
          event_type: string
          payload: Json
          phase: string
          sequence: number
          session_id: string
          target_player_id: string
        }[]
      }
      append_brain_snapshot: {
        Args: {
          fingerprint: string
          metrics: Json
          phase: string
          reason: string
          related_entity_id: string
          session_id: string
        }
        Returns: {
          created_at: string
          fingerprint: string
          metrics: Json
          phase: string
          reason: string
          related_entity_id: string
          sequence: number
          session_id: string
        }[]
      }
      approve_brain_regia_proposal: {
        Args: { proposal_id: string; session_id: string }
        Returns: {
          command_type: string
          control_mode: string
          created_at: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string
          status: string
          updated_at: string
        }[]
      }
      assign_game_roles: {
        Args: { command_id: string; game_code: string }
        Returns: {
          assigned_at: string
          command_id: string
          game_code: string
          game_id: string
          player_count: number
        }[]
      }
      advance_role_selection: {
        Args: { command_id: string; game_code: string }
        Returns: { attempt_count: number; role: string; session_id: string; status: string }[]
      }
      get_my_role_offer: {
        Args: { game_code: string }
        Returns: { expires_at: string; offer_id: string; offered_at: string; role: string; server_now: string; status: string }[]
      }
      get_my_role_partner: {
        Args: { game_code: string }
        Returns: { partner_name: string }[]
      }
      get_role_selection_status: {
        Args: { game_code: string }
        Returns: { attempt_count: number; blocked_reason: string; selection_role: string; incomplete_profiles: number; pending_expires_at: string; session_id: string; status: string }[]
      }
      respond_to_my_role_offer: {
        Args: { command_id: string; decision: string; game_code: string; offer_id: string }
        Returns: { decided_at: string; offer_id: string; status: string }[]
      }
      start_role_selection: {
        Args: { command_id: string; game_code: string }
        Returns: { attempt_count: number; role: string; session_id: string; status: string }[]
      }
      execute_approved_regia_proposal: {
        Args: { proposal_id: string; session_id: string }
        Returns: {
          action: string
          execution_id: string
          ok: boolean
          proposal_id: string
          reason: string
        }[]
      }
      get_game_authority_status: {
        Args: { p_game_code: string }
        Returns: {
          game_code: string
          game_id: string
          ready: boolean
        }[]
      }
      get_my_join_state: {
        Args: { p_game_code: string }
        Returns: {
          game_code: string
          game_id: string
          join_status: string
          nickname: string
          player_id: string
          seat_number: number
          table_number: number
        }[]
      }
      get_my_player_state: {
        Args: { game_code: string }
        Returns: {
          briefing_body: string
          briefing_title: string
          clue_body: string
          clue_title: string
          comparison_body: string
          comparison_instruction: string
          comparison_target_table_number: number
          comparison_title: string
          discovery_body: string
          discovery_title: string
          game_id: string
          lifecycle: string
          narrative_phase: string
          nickname: string
          pressure_body: string
          pressure_instruction: string
          pressure_route_title: string
          pressure_target_table_number: number
          pressure_title: string
          role: string
          role_acknowledged: boolean
          scenario_title: string
          seat_number: number
          table_number: number
        }[]
      }
      get_my_staff_access: {
        Args: never
        Returns: {
          active: boolean
          display_name: string
          staff_member_id: string
        }[]
      }
      get_staff_game_clues: {
        Args: { game_code: string }
        Returns: {
          body: string
          table_number: number
          title: string
        }[]
      }
      get_staff_game_comparisons: {
        Args: { game_code: string }
        Returns: {
          instruction: string
          source_table_number: number
          target_table_number: number
        }[]
      }
      get_staff_game_overview: {
        Args: { p_game_code: string }
        Returns: {
          briefing_body: string
          briefing_title: string
          code: string
          comparison_body: string
          comparison_title: string
          created_at: string
          discovery_body: string
          discovery_title: string
          event_name: string
          id: string
          lifecycle: string
          narrative_phase: string
          player_count: number
          pressure_body: string
          pressure_title: string
          reset_enabled: boolean
          scenario_title: string
          scenario_version_number: number
          starts_at: string
          table_count: number
          venue_name: string
        }[]
      }
      get_staff_game_pressure_routes: {
        Args: { game_code: string }
        Returns: {
          instruction: string
          source_table_number: number
          target_table_number: number
          title: string
        }[]
      }
      get_staff_game_roles: {
        Args: { game_code: string }
        Returns: {
          nickname: string
          player_id: string
          role: string
          role_acknowledged: boolean
          seat_number: number
          table_number: number
        }[]
      }
      get_staff_game_roster: {
        Args: { game_code: string }
        Returns: {
          joined_at: string
          nickname: string
          player_id: string
          seat_number: number
          table_number: number
        }[]
      }
      join_game: {
        Args: {
          p_game_code: string
          p_nickname: string
          p_seat_number: number
          p_table_number: number
        }
        Returns: {
          game_code: string
          game_id: string
          join_status: string
          nickname: string
          player_id: string
          seat_number: number
          table_number: number
        }[]
      }
      list_staff_games: {
        Args: never
        Returns: {
          event_name: string
          game_code: string
          game_id: string
          lifecycle: string
          narrative_phase: string
          player_count: number
          starts_at: string
          table_count: number
          venue_name: string
        }[]
      }
      load_authoritative_game_package: {
        Args: { game_id: string }
        Returns: {
          created_at: string
          decisive_dimension: string
          evidence_catalog: Json
          evidence_catalog_fingerprint: string
          fragment_graph_ref: string
          game_id: string
          id: string
          investigation_pair_ref: string
          package_fingerprint: string
          policy_versions: Json
          release_plan_ref: string
          resilient_evidence_plan_ref: string
          role_assignment_ref: string
          selected_candidate_ref: string
          sequence: number
          status: string
          table_distribution_ref: string
        }[]
      }
      load_brain_decision_history: {
        Args: { session_id: string }
        Returns: {
          created_at: string
          decision_id: string
          decision_type: string
          evidence: Json
          fingerprint: string
          phase: string
          scope: Json
          sequence: number
          session_id: string
          set_fingerprint: string
          severity: string
        }[]
      }
      load_brain_events: {
        Args: { session_id: string }
        Returns: {
          actor_player_id: string
          created_at: string
          event_id: string
          event_type: string
          payload: Json
          phase: string
          sequence: number
          session_id: string
          target_player_id: string
        }[]
      }
      load_brain_mission_outcome_metrics: {
        Args: { session_id: string }
        Returns: {
          acknowledged_at: string
          activated_at: string
          director_proposal_id: string
          mission_id: string
          mission_type: string
          outcome_at: string
          player_id: string
          regia_proposal_id: string
          status: string
          table_id: string
        }[]
      }
      load_brain_missions: {
        Args: { session_id: string }
        Returns: {
          activated_at: string
          mission_id: string
          mission_type: string
          phase: string
          player_id: string
          session_id: string
          source_proposal_id: string
          status: string
          target_player_id: string
        }[]
      }
      load_brain_regia_proposals: {
        Args: { session_id: string }
        Returns: {
          command_type: string
          control_mode: string
          created_at: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string
          status: string
          updated_at: string
        }[]
      }
      load_brain_snapshots: {
        Args: { session_id: string }
        Returns: {
          created_at: string
          fingerprint: string
          metrics: Json
          phase: string
          reason: string
          related_entity_id: string
          sequence: number
          session_id: string
        }[]
      }
      load_brain_suspicion_state: {
        Args: { session_id: string }
        Returns: {
          active: boolean
          confidence: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }[]
      }
      load_brain_trust_state: {
        Args: { session_id: string }
        Returns: {
          active: boolean
          level: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }[]
      }
      load_incompatible_brain_missions: {
        Args: { game_code: string }
        Returns: {
          current_phase: string
          mission_id: string
          phase: string
        }[]
      }
      load_my_active_missions: {
        Args: { session_id: string }
        Returns: {
          activated_at: string
          mission_id: string
          mission_type: string
          phase: string
          player_id: string
          session_id: string
          status: string
          target_player_id: string
        }[]
      }
      load_my_final_reveal: {
        Args: { game_code: string }
        Returns: {
          accomplice_display_name: string
          accomplice_player_id: string
          altered_value: string
          controlled_lie_dimension: string
          liar_display_name: string
          liar_player_id: string
          scapegoat_display_name: string
          scapegoat_player_id: string
          status: string
          truthful_value: string
          vote_is_correct: boolean
          vote_target_display_name: string
          vote_target_player_id: string
        }[]
      }
      load_my_final_theory_v2: {
        Args: { game_code: string }
        Returns: {
          game_id: string
          locked: boolean
          revision: number
          submitted_at: string
          updated_at: string
          voter_player_id: string
          what_choice_id: string
          what_choices: Json
          who_choices: Json
          who_player_id: string
          why_choice_id: string
          why_choices: Json
        }[]
      }
      load_my_final_vote: {
        Args: { game_code: string }
        Returns: {
          confidence: string
          session_id: string
          submitted_at: string
          target_player_id: string
          updated_at: string
        }[]
      }
      load_my_final_vote_candidates: {
        Args: { game_code: string }
        Returns: {
          display_name: string
          player_id: string
        }[]
      }
      load_my_player_feedback: {
        Args: { game_code: string }
        Returns: {
          comfort: number
          fun: number
          game_id: string
          involvement: number
          memorable_moment: string | null
          player_id: string
          recommend_score: number
          updated_at: string
        }[]
      }
      load_my_player_evidence_deliveries: {
        Args: { game_id: string }
        Returns: {
          delivered_at: string
          delivered_sequence: number
          evidence_id: string
          fingerprint: string
          game_id: string
          id: string
          player_id: string
          projection_fingerprint: string
        }[]
      }
      load_my_player_missions: {
        Args: { game_code: string }
        Returns: {
          acknowledged_at: string
          mission_id: string
          mission_type: string
          phase: string
          status: string
          target_display_name: string
          target_type: string
        }[]
      }
      load_my_player_profile: {
        Args: { game_code: string }
        Returns: {
          exposure_level: string
          game_id: string
          participation_level: string
          player_id: string
          social_style: string
          updated_at: string
        }[]
      }
      load_my_table_theory: {
        Args: { game_code: string }
        Returns: {
          checkpoint: string
          confidence: string
          created_at: string
          game_id: string
          game_table_id: string
          id: string
          phase: string
          reason: string
          revision: number
          suspected_player_id: string
          suspected_player_name: string
          table_number: number
        }[]
      }
      load_my_table_theory_candidates: {
        Args: { game_code: string }
        Returns: {
          display_name: string
          player_id: string
        }[]
      }
      load_my_player_avatars: {
        Args: { game_code: string }
        Returns: {
          avatar_path: string | null
          display_name: string
          player_id: string
          table_number: number | null
        }[]
      }
      load_my_simplified_reveal_aggregates: {
        Args: { game_code: string }
        Returns: {
          confidence_distribution: Json
          status: string
          theory_changes: Json
          vote_distribution: Json
        }[]
      }
      load_my_simplified_reveal_key_evidence: {
        Args: { game_code: string }
        Returns: {
          key_evidence: Json
          status: string
        }[]
      }
      load_staff_final_theory_v2_results: {
        Args: { game_code: string }
        Returns: {
          dimensions_correct: number
          locked: boolean
          revision: number
          voter_player_id: string
          what_choice_id: string
          what_correct: boolean
          who_correct: boolean
          who_player_id: string
          why_choice_id: string
          why_correct: boolean
        }[]
      }
      load_staff_final_vote_progress: {
        Args: { game_code: string }
        Returns: {
          eligible: number
          locked: boolean
          submitted: number
        }[]
      }
      load_staff_final_voting: {
        Args: { session_id: string }
        Returns: {
          confidence: string
          eligible_voter_id: string
          locked: boolean
          session_id: string
          submitted_at: string
          target_player_id: string
          voter_player_id: string
        }[]
      }
      load_staff_mission_outcomes: {
        Args: { game_code: string }
        Returns: {
          acknowledged_at: string
          mission_id: string
          mission_type: string
          outcome_at: string
          outcome_reason: string
          phase: string
          player_id: string
          status: string
          target_display_name: string
          target_player_id: string
          target_table_id: string
          target_type: string
        }[]
      }
      load_staff_player_feedback: {
        Args: { game_code: string }
        Returns: {
          comfort: number
          fun: number
          game_id: string
          involvement: number
          memorable_moment: string | null
          nickname: string
          player_id: string
          recommend_score: number
          updated_at: string
        }[]
      }
      load_staff_table_theories: {
        Args: { game_code: string }
        Returns: {
          checkpoint: string
          confidence: string
          created_at: string
          created_by_player_id: string
          game_id: string
          game_table_id: string
          id: string
          phase: string
          reason: string
          revision: number
          suspected_player_id: string
          suspected_player_name: string
          table_number: number
        }[]
      }
      lock_game_scenario_truth: {
        Args: { game_id: string; truth_fingerprint: string }
        Returns: {
          game_id: string
          id: string
          locked_at: string
          status: string
          truth_fingerprint: string
        }[]
      }
      publish_game_scenario_truth_v2: {
        Args: {
          game_id: string
          package_fingerprint: string
          scenario_version_id: string
          truth_fingerprint: string
          truth_snapshot: Json
        }
        Returns: {
          created_at: string
          game_id: string
          id: string
          liar_player_id: string
          locked_at: string
          schema_version: string
          source_package_fingerprint: string
          source_scenario_version_id: string
          source_type: string
          status: string
          truth_fingerprint: string
          truth_snapshot: Json
        }[]
      }
      publish_personalized_game_truth: {
        Args: {
          decisive_dimension: string
          game_id: string
          liar_player_id: string
          package_fingerprint: string
          publication_fingerprint: string
          source_scenario_version_id: string
          truth_fingerprint: string
          truth_snapshot: Json
        }
        Returns: {
          game_id: string
          package_fingerprint: string
          publication_fingerprint: string
          status: string
          truth_fingerprint: string
        }[]
      }
      reject_brain_regia_proposal: {
        Args: { proposal_id: string; session_id: string }
        Returns: {
          command_type: string
          control_mode: string
          created_at: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string
          status: string
          updated_at: string
        }[]
      }
      release_bbl_scenario_evidence: {
        Args: { command_id: string; game_code: string }
        Returns: {
          command_id: string
          delivered_count: number
          game_code: string
          game_id: string
          narrative_phase: string
        }[]
      }
      reset_game_for_testing: {
        Args: { command_id: string; game_code: string }
        Returns: {
          command_id: string
          game_code: string
          game_id: string
          lifecycle: string
          narrative_phase: string
          reset_at: string
          avatar_paths: string[]
        }[]
      }
      resolve_my_player_safe_evidence_content: {
        Args: { evidence_id: string; game_id: string }
        Returns: {
          content_version: string
          evidence_id: string
          fingerprint: string
          game_id: string
          player_id: string
          text: string
        }[]
      }
      save_authoritative_game_package:
        | {
            Args: {
              decisive_dimension: string
              fragment_graph_ref: string
              game_id: string
              investigation_pair_ref: string
              package_fingerprint: string
              policy_versions: Json
              release_plan_ref: string
              resilient_evidence_plan_ref: string
              role_assignment_ref: string
              selected_candidate_ref: string
              table_distribution_ref: string
            }
            Returns: undefined
          }
        | {
            Args: {
              decisive_dimension: string
              evidence_catalog: Json
              fragment_graph_ref: string
              game_id: string
              investigation_pair_ref: string
              package_fingerprint: string
              policy_versions: Json
              release_plan_ref: string
              resilient_evidence_plan_ref: string
              role_assignment_ref: string
              selected_candidate_ref: string
              table_distribution_ref: string
            }
            Returns: {
              created_at: string
              decisive_dimension: string
              evidence_catalog: Json
              evidence_catalog_fingerprint: string
              fragment_graph_ref: string
              game_id: string
              id: string
              investigation_pair_ref: string
              package_fingerprint: string
              policy_versions: Json
              release_plan_ref: string
              resilient_evidence_plan_ref: string
              role_assignment_ref: string
              selected_candidate_ref: string
              sequence: number
              status: string
              table_distribution_ref: string
            }[]
          }
      save_authoritative_game_package_v2: {
        Args: {
          catalog_snapshot: Json
          game_id: string
          mission_blueprint_snapshot: Json
          package_fingerprint: string
          package_snapshot: Json
          scenario_version_id: string
        }
        Returns: {
          contract_version: string
          created_at: string
          evidence_catalog: Json
          game_id: string
          id: string
          mission_blueprint_snapshot: Json
          package_fingerprint: string
          package_snapshot: Json
          scenario_version_id: string
          sequence: number
          source_kind: string
          status: string
        }[]
      }
      save_brain_regia_proposal: {
        Args: {
          command_type: string
          control_mode: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string
          status: string
        }
        Returns: {
          command_type: string
          control_mode: string
          created_at: string
          payload: Json
          proposal_id: string
          session_id: string
          source_proposal_id: string
          status: string
          updated_at: string
        }[]
      }
      save_game_scenario_truth: {
        Args: {
          decisive_dimension: string
          game_id: string
          liar_player_id: string
          schema_version: string
          source_package_fingerprint: string
          source_scenario_version_id: string
          source_type: string
          truth_fingerprint: string
          truth_snapshot: Json
        }
        Returns: {
          created_at: string
          decisive_dimension: string
          game_id: string
          id: string
          liar_player_id: string
          locked_at: string
          schema_version: string
          source_package_fingerprint: string
          source_scenario_version_id: string
          source_type: string
          status: string
          truth_fingerprint: string
          truth_snapshot: Json
        }[]
      }
      save_player_evidence_delivery: {
        Args: {
          evidence_id: string
          game_id: string
          player_id: string
          projection_fingerprint: string
        }
        Returns: {
          delivered_at: string
          delivered_sequence: number
          evidence_id: string
          fingerprint: string
          game_id: string
          id: string
          player_id: string
          projection_fingerprint: string
        }[]
      }
      set_brain_mission_outcome: {
        Args: {
          command_id?: string
          game_code: string
          mission_id: string
          outcome: string
          reason_code?: string
        }
        Returns: {
          acknowledged_at: string
          mission_id: string
          mission_type: string
          outcome_at: string
          outcome_reason: string
          phase: string
          status: string
          target_player_id: string
        }[]
      }
      set_brain_suspicion: {
        Args: {
          confidence: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }
        Returns: {
          active: boolean
          confidence: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }[]
      }
      set_brain_trust: {
        Args: {
          level: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }
        Returns: {
          active: boolean
          level: string
          phase: string
          session_id: string
          source_player_id: string
          target_player_id: string
        }[]
      }
      save_my_player_feedback: {
        Args: {
          comfort: number
          fun: number
          game_code: string
          involvement: number
          memorable_moment?: string
          recommend_score: number
        }
        Returns: {
          comfort: number
          fun: number
          game_id: string
          involvement: number
          memorable_moment: string | null
          player_id: string
          recommend_score: number
          updated_at: string
        }[]
      }
      save_my_player_profile: {
        Args: {
          exposure_level: string
          game_code: string
          participation_level: string
          social_style: string
        }
        Returns: {
          exposure_level: string
          game_id: string
          participation_level: string
          player_id: string
          social_style: string
          updated_at: string
        }[]
      }
      save_my_player_avatar: {
        Args: { avatar_path: string; game_code: string }
        Returns: {
          avatar_path: string
          game_id: string
          player_id: string
          updated_at: string
        }[]
      }
      submit_my_table_theory: {
        Args: {
          checkpoint: string
          confidence: string
          game_code: string
          reason: string
          suspected_player_id: string
        }
        Returns: {
          checkpoint: string
          confidence: string
          created_at: string
          game_id: string
          game_table_id: string
          id: string
          phase: string
          reason: string
          revision: number
          suspected_player_id: string
        }[]
      }
      submit_final_theory_v2: {
        Args: {
          game_code: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }
        Returns: {
          game_id: string
          locked: boolean
          revision: number
          submitted_at: string
          updated_at: string
          voter_player_id: string
          what_choice_id: string
          who_player_id: string
          why_choice_id: string
        }[]
      }
      submit_final_vote: {
        Args: {
          confidence?: string
          game_code: string
          target_player_id: string
        }
        Returns: {
          confidence: string
          session_id: string
          submitted_at: string
          target_player_id: string
          updated_at: string
          voter_player_id: string
        }[]
      }
      transition_game_lifecycle: {
        Args: {
          command_id: string
          expected_lifecycle: string
          game_code: string
          target_lifecycle: string
        }
        Returns: {
          changed_at: string
          command_id: string
          game_code: string
          game_id: string
          lifecycle: string
          previous_lifecycle: string
        }[]
      }
      transition_game_narrative_phase: {
        Args: {
          command_id: string
          expected_phase: string
          game_code: string
          target_phase: string
        }
        Returns: {
          changed_at: string
          command_id: string
          game_code: string
          game_id: string
          phase: string
          previous_phase: string
        }[]
      }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
