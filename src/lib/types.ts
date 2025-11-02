import type { ViewRange } from "@/lib/constants";

export type HabitStatus = "pending" | "done" | "missed";

export interface Habit {
  id: string;
  user_id: string;
  name: string;
  emoji?: string;
  coins: number;
  created_at: string;
  position: number;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  user_id: string;
  log_date: string; // ISO date yyyy-mm-dd
  status: HabitStatus;
  coins_delta: number;
  created_at: string;
}

export interface DailySummary {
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
}

export interface DashboardData {
  habits: Habit[];
  todaySummary: DailySummary | null;
  pendingHabits: Habit[];
  completedHabits: Habit[];
  missedHabits: Habit[];
  summaries: DailySummary[];
  milestonesReached: number[];
  view: ViewRange;
}

export interface HabitPayload {
  name: string;
  emoji?: string;
  coins?: number;
  position?: number;
}

export interface UpdateHabitPayload extends HabitPayload {
  id: string;
}

export interface HabitStatusPayload {
  habitId: string;
  status: HabitStatus;
  date?: string; // iso date, defaults to today
}

export interface RangeQuery {
  range: ViewRange;
}

export interface ShareCardData {
  streak: number;
  coins: number;
  completed: number;
  total: number;
}

