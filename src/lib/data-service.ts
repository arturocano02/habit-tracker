import { randomUUID } from "node:crypto";

import { addDays, formatISO9075 } from "date-fns";

import { DEFAULT_USER_ID, MILESTONES } from "@/lib/constants";
import { buildDateSeries, getRangeStart, isPastDay, toDateKey } from "@/lib/date";
import type {
  DailySummary,
  Habit,
  HabitLog,
  HabitPayload,
  HabitStatusPayload,
  ViewRange,
} from "@/lib/types";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type DataServiceOptions = {
  userId?: string;
};

const SUPABASE_ENABLED = Boolean(
  (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    (process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_ANON_KEY),
);

interface DataService {
  listHabits(options?: DataServiceOptions): Promise<Habit[]>;
  createHabit(payload: HabitPayload, options?: DataServiceOptions): Promise<Habit>;
  updateHabit(
    payload: HabitPayload & { id: string },
    options?: DataServiceOptions,
  ): Promise<Habit>;
  deleteHabit(id: string, options?: DataServiceOptions): Promise<void>;
  getDailySummaries(
    range: ViewRange,
    options?: DataServiceOptions,
  ): Promise<DailySummary[]>;
  setHabitStatus(
    payload: HabitStatusPayload,
    options?: DataServiceOptions,
  ): Promise<{ log: HabitLog; summary: DailySummary }>;
  ensureDailySeed(dateKey: string, options?: DataServiceOptions): Promise<void>;
  autoFailPreviousDay(options?: DataServiceOptions): Promise<void>;
  getMilestones(options?: DataServiceOptions): Promise<number[]>;
}

const coinsForStatus = (status: HabitLog["status"], baseCoins: number) => {
  switch (status) {
    case "done":
      return baseCoins;
    case "missed":
      return baseCoins * -1;
    default:
      return 0;
  }
};

const toHabit = (row: any): Habit => ({
  id: row.id,
  user_id: row.user_id,
  name: row.name,
  emoji: row.emoji ?? undefined,
  coins: row.coins ?? 10,
  position: row.position ?? 0,
  created_at: row.created_at ?? new Date().toISOString(),
});

const toSummary = (row: any): DailySummary => ({
  id: row.id,
  user_id: row.user_id,
  log_date: row.log_date,
  total_coins: row.total_coins ?? 0,
  completed: row.completed ?? 0,
  missed: row.missed ?? 0,
  total_habits: row.total_habits ?? 0,
  streak: row.streak ?? 0,
  created_at: row.created_at ?? new Date().toISOString(),
  updated_at: row.updated_at ?? new Date().toISOString(),
});

class SupabaseDataService implements DataService {
  private readonly supabase = getSupabaseServerClient();

  async listHabits({ userId = DEFAULT_USER_ID }: DataServiceOptions = {}) {
    const { data, error } = await this.supabase
      .from("habits")
      .select("*")
      .eq("user_id", userId)
      .order("position", { ascending: true });

    if (error) {
      throw error;
    }

    return data.map(toHabit);
  }

  async createHabit(
    { name, emoji, coins = 10, position }: HabitPayload,
    { userId = DEFAULT_USER_ID }: DataServiceOptions = {},
  ) {
    const { data: existing } = await this.supabase
      .from("habits")
      .select("position")
      .eq("user_id", userId)
      .order("position", { ascending: false })
      .limit(1)
      .maybeSingle();

    const computedPosition = position ?? (existing?.position ?? 0) + 1;

    const { data, error } = await this.supabase
      .from("habits")
      .insert({
        name,
        emoji: emoji ?? null,
        coins,
        position: computedPosition,
        user_id: userId,
      })
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return toHabit(data);
  }

  async updateHabit(
    { id, name, emoji, coins = 10, position }: HabitPayload & { id: string },
    { userId = DEFAULT_USER_ID }: DataServiceOptions = {},
  ) {
    const { data, error } = await this.supabase
      .from("habits")
      .update({
        name,
        emoji: emoji ?? null,
        coins,
        position,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    return toHabit(data);
  }

  async deleteHabit(id: string, { userId = DEFAULT_USER_ID }: DataServiceOptions = {}) {
    const { error } = await this.supabase
      .from("habits")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      throw error;
    }
  }

  async ensureDailySeed(
    dateKey: string,
    { userId = DEFAULT_USER_ID }: DataServiceOptions = {},
  ) {
    const { data: habits } = await this.supabase
      .from("habits")
      .select("id, coins")
      .eq("user_id", userId);

    if (!habits || habits.length === 0) {
      return;
    }

    const { data: existingLogs, error: logsError } = await this.supabase
      .from("habit_logs")
      .select("habit_id")
      .eq("user_id", userId)
      .eq("log_date", dateKey);

    if (logsError) {
      throw logsError;
    }

    const missing = new Set(habits.map((h) => h.id));
    existingLogs?.forEach((log) => missing.delete(log.habit_id));

    if (missing.size > 0) {
      const rows = Array.from(missing).map((habitId) => ({
        habit_id: habitId,
        user_id: userId,
        log_date: dateKey,
        status: "pending" as const,
        coins_delta: 0,
      }));
      const { error } = await this.supabase.from("habit_logs").insert(rows);
      if (error) {
        throw error;
      }
    }

    await this.ensureDailySummary(dateKey, userId);
  }

  private async ensureDailySummary(dateKey: string, userId: string) {
    const { data: summary } = await this.supabase
      .from("daily_logs")
      .select("id")
      .eq("user_id", userId)
      .eq("log_date", dateKey)
      .maybeSingle();

    if (!summary) {
      const { data: habitsCount } = await this.supabase
        .from("habits")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);

      const total = habitsCount?.length ?? 0;
      await this.supabase.from("daily_logs").insert({
        user_id: userId,
        log_date: dateKey,
        total_habits: total,
        streak: 0,
      });
    }
  }

  private async recomputeSummary(dateKey: string, userId: string) {
    const { data: habits } = await this.supabase
      .from("habits")
      .select("id, coins")
      .eq("user_id", userId);

    const totalHabits = habits?.length ?? 0;

    const { data: logs } = await this.supabase
      .from("habit_logs")
      .select("status, coins_delta")
      .eq("user_id", userId)
      .eq("log_date", dateKey);

    const completed = logs?.filter((log) => log.status === "done").length ?? 0;
    const missed = logs?.filter((log) => log.status === "missed").length ?? 0;
    const totalCoins = logs?.reduce((acc, log) => acc + (log.coins_delta ?? 0), 0) ?? 0;

    const prevDate = toDateKey(addDays(new Date(`${dateKey}T00:00:00Z`), -1));
    const { data: prevSummary } = await this.supabase
      .from("daily_logs")
      .select("streak")
      .eq("user_id", userId)
      .eq("log_date", prevDate)
      .maybeSingle();

    const nextStreak = completed === totalHabits && totalHabits > 0 ? (prevSummary?.streak ?? 0) + 1 : 0;

    const { data, error } = await this.supabase
      .from("daily_logs")
      .update({
        total_habits: totalHabits,
        completed,
        missed,
        total_coins: totalCoins,
        streak: nextStreak,
        updated_at: formatISO9075(new Date()),
      })
      .eq("user_id", userId)
      .eq("log_date", dateKey)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    await this.syncMilestones(userId, nextStreak, dateKey);

    return toSummary(data);
  }

  private async syncMilestones(userId: string, streak: number, dateKey: string) {
    if (!MILESTONES.includes(streak)) {
      return;
    }

    const { data } = await this.supabase
      .from("milestone_events")
      .select("milestone")
      .eq("user_id", userId)
      .eq("milestone", streak)
      .maybeSingle();

    if (!data) {
      await this.supabase.from("milestone_events").insert({
        user_id: userId,
        milestone: streak,
        reached_on: dateKey,
      });
    }
  }

  async getDailySummaries(
    range: ViewRange,
    { userId = DEFAULT_USER_ID }: DataServiceOptions = {},
  ) {
    const from = getRangeStart(range);
    const { data, error } = await this.supabase
      .from("daily_logs")
      .select("*")
      .eq("user_id", userId)
      .gte("log_date", toDateKey(from))
      .order("log_date", { ascending: true });

    if (error) {
      throw error;
    }

    return data.map(toSummary);
  }

  async setHabitStatus(
    { habitId, status, date }: HabitStatusPayload,
    { userId = DEFAULT_USER_ID }: DataServiceOptions = {},
  ) {
    const dateKey = toDateKey(date ? new Date(date) : new Date());
    await this.ensureDailySeed(dateKey, { userId });

    const { data: habit, error: habitError } = await this.supabase
      .from("habits")
      .select("coins")
      .eq("id", habitId)
      .eq("user_id", userId)
      .single();

    if (habitError) {
      throw habitError;
    }

    const coins_delta = coinsForStatus(status, habit?.coins ?? 10);

    const { data: log, error } = await this.supabase
      .from("habit_logs")
      .update({
        status,
        coins_delta,
      })
      .eq("habit_id", habitId)
      .eq("log_date", dateKey)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (error) {
      throw error;
    }

    const summary = await this.recomputeSummary(dateKey, userId);

    return {
      log: {
        id: log.id,
        habit_id: log.habit_id,
        user_id: log.user_id,
        log_date: log.log_date,
        status: log.status,
        coins_delta: log.coins_delta,
        created_at: log.created_at,
      },
      summary,
    };
  }

  async autoFailPreviousDay({ userId = DEFAULT_USER_ID }: DataServiceOptions = {}) {
    const yesterday = toDateKey(addDays(new Date(), -1));
    const { data: pending } = await this.supabase
      .from("habit_logs")
      .select("id, habit_id")
      .eq("user_id", userId)
      .eq("log_date", yesterday)
      .eq("status", "pending");

    if (!pending || pending.length === 0) {
      return;
    }

    const { data: habits } = await this.supabase
      .from("habits")
      .select("id, coins")
      .eq("user_id", userId);

    const coinsMap = new Map(habits?.map((h) => [h.id, h.coins ?? 10]));

    const { error } = await this.supabase
      .from("habit_logs")
      .update((row) => ({
        status: "missed",
        coins_delta: coinsForStatus("missed", coinsMap.get(row.habit_id) ?? 10),
      }))
      .in(
        "id",
        pending.map((p) => p.id),
      );

    if (error) {
      throw error;
    }

    await this.recomputeSummary(yesterday, userId);
  }

  async getMilestones({ userId = DEFAULT_USER_ID }: DataServiceOptions = {}) {
    const { data, error } = await this.supabase
      .from("milestone_events")
      .select("milestone")
      .eq("user_id", userId)
      .order("milestone", { ascending: true });

    if (error) {
      throw error;
    }

    return data.map((item) => item.milestone);
  }
}

type InMemoryState = {
  habits: Habit[];
  logs: HabitLog[];
  summaries: DailySummary[];
  milestones: Map<string, number[]>;
};

const ensureGlobalState = (): InMemoryState => {
  const globalKey = "__arturocoin_state";
  const g = globalThis as typeof globalThis & { [key: string]: InMemoryState | undefined };
  if (!g[globalKey]) {
    const now = new Date();
    const today = toDateKey(now);
    g[globalKey] = {
      habits: [
        {
          id: randomUUID(),
          user_id: DEFAULT_USER_ID,
          name: "Hydrate with 500ml",
          emoji: "💧",
          coins: 15,
          position: 1,
          created_at: now.toISOString(),
        },
        {
          id: randomUUID(),
          user_id: DEFAULT_USER_ID,
          name: "Morning Mobility Flow",
          emoji: "🧘",
          coins: 20,
          position: 2,
          created_at: now.toISOString(),
        },
        {
          id: randomUUID(),
          user_id: DEFAULT_USER_ID,
          name: "Inbox Zero Sweep",
          emoji: "📬",
          coins: 25,
          position: 3,
          created_at: now.toISOString(),
        },
      ],
      logs: [],
      summaries: [
        {
          id: randomUUID(),
          user_id: DEFAULT_USER_ID,
          log_date: today,
          total_coins: 0,
          completed: 0,
          missed: 0,
          total_habits: 3,
          streak: 0,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
        },
      ],
      milestones: new Map([[DEFAULT_USER_ID, []]]),
    };
  }

  return g[globalKey]!;
};

class InMemoryDataService implements DataService {
  private get state() {
    return ensureGlobalState();
  }

  async listHabits() {
    return this.state.habits.slice().sort((a, b) => a.position - b.position);
  }

  async createHabit({ name, emoji, coins = 10 }: HabitPayload) {
    const id = randomUUID();
    const position = this.state.habits.length + 1;
    const habit: Habit = {
      id,
      user_id: DEFAULT_USER_ID,
      name,
      emoji,
      coins,
      position,
      created_at: new Date().toISOString(),
    };
    this.state.habits.push(habit);
    return habit;
  }

  async updateHabit({ id, name, emoji, coins = 10 }: HabitPayload & { id: string }) {
    const target = this.state.habits.find((h) => h.id === id);
    if (!target) {
      throw new Error("Habit not found");
    }
    target.name = name;
    target.emoji = emoji;
    target.coins = coins;
    return target;
  }

  async deleteHabit(id: string) {
    this.state.habits = this.state.habits.filter((h) => h.id !== id);
  }

  async ensureDailySeed(dateKey: string) {
    const logs = this.state.logs.filter((log) => log.log_date === dateKey);
    const missing = this.state.habits.filter(
      (habit) => !logs.some((log) => log.habit_id === habit.id),
    );
    missing.forEach((habit) => {
      this.state.logs.push({
        id: randomUUID(),
        habit_id: habit.id,
        user_id: DEFAULT_USER_ID,
        log_date: dateKey,
        status: "pending",
        coins_delta: 0,
        created_at: new Date().toISOString(),
      });
    });

    if (!this.state.summaries.some((summary) => summary.log_date === dateKey)) {
      this.state.summaries.push({
        id: randomUUID(),
        user_id: DEFAULT_USER_ID,
        log_date: dateKey,
        total_coins: 0,
        completed: 0,
        missed: 0,
        total_habits: this.state.habits.length,
        streak: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  }

  private recompute(dateKey: string) {
    const summary = this.state.summaries.find((s) => s.log_date === dateKey);
    if (!summary) {
      throw new Error("Summary missing");
    }
    const logs = this.state.logs.filter((log) => log.log_date === dateKey);
    summary.total_habits = this.state.habits.length;
    summary.completed = logs.filter((log) => log.status === "done").length;
    summary.missed = logs.filter((log) => log.status === "missed").length;
    summary.total_coins = logs.reduce((acc, log) => acc + log.coins_delta, 0);
    const yesterday = toDateKey(addDays(new Date(`${dateKey}T00:00:00Z`), -1));
    const prev = this.state.summaries.find((s) => s.log_date === yesterday);
    summary.streak =
      summary.completed === summary.total_habits && summary.total_habits > 0
        ? (prev?.streak ?? 0) + 1
        : 0;
    summary.updated_at = new Date().toISOString();

    if (MILESTONES.includes(summary.streak)) {
      const milestones = this.state.milestones.get(DEFAULT_USER_ID) ?? [];
      if (!milestones.includes(summary.streak)) {
        milestones.push(summary.streak);
        this.state.milestones.set(DEFAULT_USER_ID, milestones);
      }
    }

    return summary;
  }

  async setHabitStatus({ habitId, status, date }: HabitStatusPayload) {
    const dateKey = toDateKey(date ? new Date(date) : new Date());
    await this.ensureDailySeed(dateKey);
    const log = this.state.logs.find(
      (entry) => entry.habit_id === habitId && entry.log_date === dateKey,
    );
    if (!log) {
      throw new Error("Log entry missing");
    }
    const habit = this.state.habits.find((h) => h.id === habitId);
    const coins = coinsForStatus(status, habit?.coins ?? 10);
    log.status = status;
    log.coins_delta = coins;
    const summary = this.recompute(dateKey);
    return { log, summary };
  }

  async getDailySummaries(range: ViewRange) {
    const start = getRangeStart(range);
    const startKey = toDateKey(start);
    return this.state.summaries
      .filter((summary) => summary.log_date >= startKey)
      .sort((a, b) => a.log_date.localeCompare(b.log_date));
  }

  async autoFailPreviousDay() {
    const yesterday = toDateKey(addDays(new Date(), -1));
    this.state.logs
      .filter((log) => log.log_date === yesterday && log.status === "pending")
      .forEach((log) => {
        const habit = this.state.habits.find((h) => h.id === log.habit_id);
        log.status = "missed";
        log.coins_delta = coinsForStatus("missed", habit?.coins ?? 10);
      });
    this.recompute(yesterday);
  }

  async getMilestones() {
    return this.state.milestones.get(DEFAULT_USER_ID) ?? [];
  }
}

export const dataService: DataService = SUPABASE_ENABLED
  ? new SupabaseDataService()
  : new InMemoryDataService();

export const ensureDemoSeed = async (dateKey: string) => {
  if (!SUPABASE_ENABLED) {
    await (dataService as InMemoryDataService).ensureDailySeed(dateKey);
  }
};

export const isUsingSupabase = SUPABASE_ENABLED;

