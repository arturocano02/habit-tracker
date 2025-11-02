export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      daily_logs: {
        Row: {
          id: string;
          user_id: string;
          log_date: string;
          total_coins: number;
          completed: number;
          missed: number;
          total_habits: number;
          streak: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          log_date: string;
          total_coins?: number;
          completed?: number;
          missed?: number;
          total_habits?: number;
          streak?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          log_date?: string;
          total_coins?: number;
          completed?: number;
          missed?: number;
          total_habits?: number;
          streak?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      habit_logs: {
        Row: {
          id: string;
          habit_id: string;
          user_id: string;
          log_date: string;
          status: "pending" | "done" | "missed";
          coins_delta: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          habit_id: string;
          user_id: string;
          log_date: string;
          status?: "pending" | "done" | "missed";
          coins_delta?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          habit_id?: string;
          user_id?: string;
          log_date?: string;
          status?: "pending" | "done" | "missed";
          coins_delta?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey";
            columns: ["habit_id"];
            referencedRelation: "habits";
            referencedColumns: ["id"];
          },
        ];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          emoji: string | null;
          coins: number;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          emoji?: string | null;
          coins?: number;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          name?: string;
          emoji?: string | null;
          coins?: number;
          position?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      milestone_events: {
        Row: {
          id: string;
          user_id: string;
          milestone: number;
          reached_on: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          milestone: number;
          reached_on: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          milestone?: number;
          reached_on?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

