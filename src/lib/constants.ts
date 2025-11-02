export const APP_NAME = "ArturoCoin Habit Tracker";

export const DEFAULT_USER_ID =
  process.env.NEXT_PUBLIC_DEMO_USER_ID ?? "demo-user";

export const ACCENT_COLOR = "#00FFC2";
export const NEGATIVE_COLOR = "#FF2E63";
export const BACKGROUND_COLOR = "#0A0A0A";
export const CARD_COLOR = "#111111";

export const VIEW_RANGES = [
  "day",
  "week",
  "month",
  "year",
  "all",
] as const;

export type ViewRange = (typeof VIEW_RANGES)[number];

export const MILESTONES = [3, 7, 30, 90];

export const MIDNIGHT_CRON_NOTE =
  "Schedule the /api/logs/reset endpoint to run nightly to auto-mark missed habits.";

