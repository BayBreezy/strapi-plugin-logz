import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import {
  BUCKET_COUNT,
  createdAtBetween,
  getPeriodRange,
  getTimeBuckets,
  parseDateParam,
  parseFilterBy,
} from "../../server/src/utils/dates";

// Wednesday, 15 January 2025, 13:45 local time
const now = dayjs(new Date(2025, 0, 15, 13, 45));

describe("parseFilterBy", () => {
  it("accepts month and defaults everything else to week", () => {
    expect(parseFilterBy("month")).toBe("month");
    expect(parseFilterBy("week")).toBe("week");
    expect(parseFilterBy("year")).toBe("week");
    expect(parseFilterBy(undefined)).toBe("week");
    expect(parseFilterBy(["month"])).toBe("week");
  });
});

describe("getTimeBuckets", () => {
  it("returns the last 7 days, most recent first", () => {
    const buckets = getTimeBuckets("week", now);
    expect(buckets).toHaveLength(BUCKET_COUNT);
    expect(buckets.map((b) => b.name)).toEqual([
      "Wednesday",
      "Tuesday",
      "Monday",
      "Sunday",
      "Saturday",
      "Friday",
      "Thursday",
    ]);
    expect(buckets[0].start).toBe(now.startOf("day").toISOString());
    expect(buckets[0].end).toBe(now.endOf("day").toISOString());
    expect(buckets[6].start).toBe(now.subtract(6, "day").startOf("day").toISOString());
  });

  it("returns the last 7 months, most recent first", () => {
    const buckets = getTimeBuckets("month", now);
    expect(buckets.map((b) => b.name)).toEqual([
      "January",
      "December",
      "November",
      "October",
      "September",
      "August",
      "July",
    ]);
    expect(buckets[0].start).toBe(now.startOf("month").toISOString());
    expect(buckets[0].end).toBe(now.endOf("month").toISOString());
  });

  it("returns contiguous buckets with no gaps or overlaps", () => {
    for (const filter of ["week", "month"] as const) {
      const buckets = getTimeBuckets(filter, now);
      for (let i = 0; i < buckets.length - 1; i++) {
        const newer = buckets[i];
        const older = buckets[i + 1];
        expect(dayjs(newer.start).diff(dayjs(older.end))).toBe(1);
      }
    }
  });
});

describe("getPeriodRange", () => {
  it("covers all the buckets", () => {
    expect(getPeriodRange("week", now)).toEqual({
      start: now.subtract(6, "day").startOf("day").toISOString(),
      end: now.endOf("day").toISOString(),
    });
    expect(getPeriodRange("month", now)).toEqual({
      start: now.subtract(6, "month").startOf("month").toISOString(),
      end: now.endOf("month").toISOString(),
    });
  });
});

describe("createdAtBetween", () => {
  it("builds inclusive filters and omits missing bounds", () => {
    expect(createdAtBetween("a", "b")).toEqual({ createdAt: { $gte: "a", $lte: "b" } });
    expect(createdAtBetween("a")).toEqual({ createdAt: { $gte: "a" } });
    expect(createdAtBetween(undefined, "b")).toEqual({ createdAt: { $lte: "b" } });
    expect(createdAtBetween()).toEqual({});
  });
});

describe("parseDateParam", () => {
  it("expands date only values to the whole day", () => {
    expect(parseDateParam("2025-01-15", "start")).toBe(dayjs("2025-01-15").startOf("day").toISOString());
    expect(parseDateParam("2025-01-15", "end")).toBe(dayjs("2025-01-15").endOf("day").toISOString());
  });

  it("keeps full timestamps as they are", () => {
    expect(parseDateParam("2025-01-15T10:00:00.000Z", "start")).toBe("2025-01-15T10:00:00.000Z");
    expect(parseDateParam("2025-01-15T10:00:00.000Z", "end")).toBe("2025-01-15T10:00:00.000Z");
  });

  it("ignores empty values", () => {
    expect(parseDateParam(undefined, "start")).toBeUndefined();
    expect(parseDateParam("", "start")).toBeUndefined();
    expect(parseDateParam(null, "end")).toBeUndefined();
  });

  it("rejects invalid values", () => {
    expect(() => parseDateParam("not-a-date", "start")).toThrow("Invalid date");
    expect(() => parseDateParam(["2025-01-01"], "start")).toThrow("Invalid date");
  });
});
