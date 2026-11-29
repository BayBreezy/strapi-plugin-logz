import dayjs, { type Dayjs } from "dayjs";

export type FilterBy = "week" | "month";

export interface TimeBucket {
  /** Label shown on the chart (e.g. `Monday` or `January`) */
  name: string;
  /** ISO start of the bucket (inclusive) */
  start: string;
  /** ISO end of the bucket (inclusive) */
  end: string;
}

/** Number of buckets returned for the dashboard charts */
export const BUCKET_COUNT = 7;

/**
 * Normalize the `filterBy` query parameter. Anything other than `month` falls back to `week`.
 */
export const parseFilterBy = (value: unknown): FilterBy => (value === "month" ? "month" : "week");

/**
 * Get the time buckets for the dashboard charts, most recent first.
 *
 * - `week`: the last 7 days (including today)
 * - `month`: the last 7 months (including the current month)
 */
export const getTimeBuckets = (filterBy: FilterBy, now: Dayjs = dayjs()): TimeBucket[] => {
  const unit = filterBy === "month" ? "month" : "day";
  const format = filterBy === "month" ? "MMMM" : "dddd";
  return Array.from({ length: BUCKET_COUNT }, (_, i) => {
    const date = now.subtract(i, unit);
    return {
      name: date.format(format),
      start: date.startOf(unit).toISOString(),
      end: date.endOf(unit).toISOString(),
    };
  });
};

/**
 * Get the full range covered by the buckets for a filter
 */
export const getPeriodRange = (filterBy: FilterBy, now: Dayjs = dayjs()) => {
  const buckets = getTimeBuckets(filterBy, now);
  return { start: buckets[buckets.length - 1].start, end: buckets[0].end };
};

/** Build a `createdAt` filter for a range (both bounds inclusive) */
export const createdAtBetween = (start?: string, end?: string) => {
  const createdAt: Record<string, string> = {};
  if (start) createdAt.$gte = start;
  if (end) createdAt.$lte = end;
  return Object.keys(createdAt).length ? { createdAt } : {};
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Parse a date query parameter.
 *
 * Date only values (`YYYY-MM-DD`) are expanded to the start/end of that day.
 * Full timestamps are used as is.
 *
 * @throws {Error} when the value is not a valid date
 */
export const parseDateParam = (value: unknown, boundary: "start" | "end"): string | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") throw new Error("Invalid date");
  const date = dayjs(value);
  if (!date.isValid()) throw new Error(`Invalid date: ${value}`);
  if (DATE_ONLY.test(value)) {
    return (boundary === "start" ? date.startOf("day") : date.endOf("day")).toISOString();
  }
  return date.toISOString();
};
