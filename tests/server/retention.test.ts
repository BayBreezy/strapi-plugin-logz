import dayjs from "dayjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import plugin from "../../server/src";
import {
  getRetentionCutoff,
  RETENTION_FIRST_RUN_DELAY_MS,
  RETENTION_INTERVAL_MS,
  startRetentionSchedule,
  stopRetentionSchedule,
} from "../../server/src/utils/retention";
import { createStrapiMock } from "./helpers";

describe("getRetentionCutoff", () => {
  const now = dayjs("2025-03-10T12:00:00.000Z");

  it("returns the date before which logs are deleted", () => {
    expect(getRetentionCutoff(30, now)?.toISOString()).toBe(now.subtract(30, "day").toISOString());
  });

  it.each([null, undefined, 0, -1, "30", NaN, Infinity])("is disabled for %s", (value) => {
    expect(getRetentionCutoff(value, now)).toBeNull();
  });
});

describe("retention schedule", () => {
  let mock: ReturnType<typeof createStrapiMock>;
  let applyRetention: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    mock = createStrapiMock();
    applyRetention = vi.fn(async () => 0);
    mock.services.logz = { applyRetention };
  });

  afterEach(() => {
    stopRetentionSchedule();
    vi.useRealTimers();
  });

  it("is not scheduled when retentionDays is not set", async () => {
    expect(startRetentionSchedule(mock.strapi as any, "logz")).toBe(false);
    await vi.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS * 2);
    expect(applyRetention).not.toHaveBeenCalled();
  });

  it("runs shortly after startup and then every hour", async () => {
    mock.config["plugin::logz"] = { retentionDays: 7 };
    expect(startRetentionSchedule(mock.strapi as any, "logz")).toBe(true);
    expect(applyRetention).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(RETENTION_FIRST_RUN_DELAY_MS);
    expect(applyRetention).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS);
    expect(applyRetention).toHaveBeenCalledTimes(2);
  });

  it("stops when the plugin is destroyed", async () => {
    mock.config["plugin::logz"] = { retentionDays: 7 };
    startRetentionSchedule(mock.strapi as any, "logz");
    plugin.destroy({ strapi: mock.strapi as any });
    await vi.advanceTimersByTimeAsync(RETENTION_INTERVAL_MS * 3);
    expect(applyRetention).not.toHaveBeenCalled();
  });

  it("does not schedule twice", async () => {
    mock.config["plugin::logz"] = { retentionDays: 7 };
    startRetentionSchedule(mock.strapi as any, "logz");
    startRetentionSchedule(mock.strapi as any, "logz");
    await vi.advanceTimersByTimeAsync(RETENTION_FIRST_RUN_DELAY_MS);
    expect(applyRetention).toHaveBeenCalledTimes(1);
  });

  it("logs failures instead of crashing", async () => {
    mock.config["plugin::logz"] = { retentionDays: 7 };
    applyRetention.mockRejectedValueOnce(new Error("db down"));
    startRetentionSchedule(mock.strapi as any, "logz");
    await vi.advanceTimersByTimeAsync(RETENTION_FIRST_RUN_DELAY_MS);
    expect(mock.strapi.log.error).toHaveBeenCalled();
  });

  it("is started by bootstrap", async () => {
    mock.config["plugin::logz"] = { retentionDays: 7 };
    const strapi = {
      ...mock.strapi,
      admin: { services: { permission: { actionProvider: { registerMany: vi.fn() } } } },
    };
    await plugin.bootstrap({ strapi } as any);
    await vi.advanceTimersByTimeAsync(RETENTION_FIRST_RUN_DELAY_MS);
    expect(applyRetention).toHaveBeenCalledTimes(1);
  });
});
