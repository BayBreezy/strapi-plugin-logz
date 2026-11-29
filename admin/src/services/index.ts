import { useFetchClient } from "@strapi/strapi/admin";
import dayjs from "dayjs";
import { saveAs } from "file-saver";
import { useMemo } from "react";
import { PLUGIN_ID } from "../pluginId";
import type {
  DashboardTotal,
  FilterBy,
  LogDetails,
  LogEntry,
  LoginVsRegister,
  LogsParams,
  Pagination,
  RequestsOverTime,
} from "../types";

type GetFn = <T = any>(url: string, config?: { params?: Record<string, unknown> }) => Promise<{ data: T }>;

/**
 * Create the API client used by the admin panel.
 *
 * Requests are made with Strapi's admin fetch client so the admin's credentials are sent with them.
 */
export const createLogzApi = (get: GetFn, save: typeof saveAs = saveAs) => ({
  /**
   * Download the logs created between `start` and `end` (whole days, in the browser's timezone)
   */
  async downloadLogs({ start, end }: { start?: Date | string | null; end?: Date | string | null }) {
    const params: Record<string, string> = {};
    if (start) params.start = dayjs(start).startOf("day").toISOString();
    if (end) params.end = dayjs(end).endOf("day").toISOString();
    const { data } = await get<{ data: { fileName: string; csv: string } }>(`/${PLUGIN_ID}/download`, {
      params,
    });
    const fileName = data.data.fileName || `logs-${dayjs().format("YYYY-MM-DD")}.csv`;
    save(new Blob([data.data.csv], { type: "text/csv;charset=utf-8" }), fileName);
  },
  async getDashboardTotals() {
    const { data } = await get<{ data: DashboardTotal }>(`/${PLUGIN_ID}/dashboard-totals`);
    return data.data;
  },
  async requestsOverTime(filterBy: FilterBy = "week") {
    const { data } = await get<{ data: RequestsOverTime[] }>(`/${PLUGIN_ID}/requests-over-time`, {
      params: { filterBy },
    });
    return data.data;
  },
  async loginVsRegister(filterBy: FilterBy = "week") {
    const { data } = await get<{ data: LoginVsRegister[] }>(`/${PLUGIN_ID}/login-vs-register`, {
      params: { filterBy },
    });
    return data.data;
  },
  /**
   * Get a page of logs. Dates are expanded to whole days in the browser's timezone.
   */
  async getLogs({ start, end, ...filters }: LogsParams = {}) {
    const params: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== "") params[key] = value;
    }
    if (start) params.start = dayjs(start).startOf("day").toISOString();
    if (end) params.end = dayjs(end).endOf("day").toISOString();
    const { data } = await get<{ data: LogEntry[]; pagination: Pagination }>(`/${PLUGIN_ID}/logs`, {
      params,
    });
    return data;
  },
  /**
   * Get all the details of a log
   */
  async getLog(id: number) {
    const { data } = await get<{ data: LogDetails }>(`/${PLUGIN_ID}/logs/${id}`);
    return data.data;
  },
  async mostAccessed(filterBy: FilterBy = "week") {
    const { data } = await get<{ data: RequestsOverTime[] }>(`/${PLUGIN_ID}/most-accessed`, {
      params: { filterBy },
    });
    return data.data;
  },
});

export type LogzApi = ReturnType<typeof createLogzApi>;

/**
 * Hook that returns the Logz API client for the current admin user
 */
export const useLogzApi = (): LogzApi => {
  const { get } = useFetchClient();
  return useMemo(() => createLogzApi(get as GetFn), [get]);
};
