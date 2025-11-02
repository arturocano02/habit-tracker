import { addDays, eachDayOfInterval, endOfDay, parseISO, startOfDay } from "date-fns";

import type { ViewRange } from "@/lib/constants";

export const todayIso = () => startOfDay(new Date()).toISOString();

export const toDateKey = (value: Date | string) => {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toISOString().slice(0, 10);
};

export const getRangeStart = (view: ViewRange) => {
  const now = startOfDay(new Date());
  switch (view) {
    case "day":
      return now;
    case "week":
      return addDays(now, -6);
    case "month":
      return addDays(now, -29);
    case "year":
      return addDays(now, -364);
    case "all":
    default:
      return addDays(now, -729);
  }
};

export const buildDateSeries = (view: ViewRange) => {
  const start = getRangeStart(view);
  const end = endOfDay(new Date());
  return eachDayOfInterval({ start, end }).map(toDateKey);
};

export const isPastDay = (dateKey: string) => {
  const today = toDateKey(new Date());
  return dateKey < today;
};

export const isToday = (dateKey: string) => {
  const today = toDateKey(new Date());
  return dateKey === today;
};

export const parseDateKey = (dateKey: string) => parseISO(`${dateKey}T00:00:00Z`);

