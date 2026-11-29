import type { Core } from "@strapi/strapi";
import dayjs, { type Dayjs } from "dayjs";

/** How often the retention cleanup runs */
export const RETENTION_INTERVAL_MS = 60 * 60 * 1000;
/** Delay before the first cleanup, so it does not slow down the startup */
export const RETENTION_FIRST_RUN_DELAY_MS = 30 * 1000;

/**
 * Get the date before which logs should be deleted, or `null` when retention is disabled
 */
export const getRetentionCutoff = (retentionDays: unknown, now: Dayjs = dayjs()): Date | null => {
  if (typeof retentionDays !== "number" || !Number.isFinite(retentionDays) || retentionDays <= 0) {
    return null;
  }
  return now.subtract(retentionDays, "day").toDate();
};

let timers: { first?: NodeJS.Timeout; interval?: NodeJS.Timeout } = {};

/**
 * Run the retention cleanup shortly after startup, then every hour.
 *
 * Plain timers are used instead of Strapi's cron, which is disabled unless the app enables it.
 * Nothing is scheduled when `retentionDays` is not set.
 */
export const startRetentionSchedule = (strapi: Core.Strapi, pluginName: string) => {
  stopRetentionSchedule();
  const retentionDays = strapi.config.get<{ retentionDays?: unknown }>(
    `plugin::${pluginName}`,
    {}
  )?.retentionDays;
  if (!getRetentionCutoff(retentionDays)) return false;

  const run = () =>
    Promise.resolve()
      .then(() => strapi.plugin(pluginName).service(pluginName).applyRetention())
      .catch((error) => {
        strapi.log.error("[logz] The retention cleanup failed");
        strapi.log.error(error);
      });

  timers.first = setTimeout(run, RETENTION_FIRST_RUN_DELAY_MS);
  timers.interval = setInterval(run, RETENTION_INTERVAL_MS);
  // Never keep the process alive just for the cleanup
  timers.first.unref?.();
  timers.interval.unref?.();
  return true;
};

/** Stop the retention cleanup */
export const stopRetentionSchedule = () => {
  if (timers.first) clearTimeout(timers.first);
  if (timers.interval) clearInterval(timers.interval);
  timers = {};
};
