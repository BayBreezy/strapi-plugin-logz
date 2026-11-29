import type { ComponentType } from "react";

export type FilterBy = "week" | "month";

export interface DashboardTotal {
  totalRequests: number;
  totalLoginRequests: number;
  totalRegisterRequests: number;
  totalErrorRequests: number;
}

export interface DashboardStat {
  value: number;
  description: string;
  icon: ComponentType<any>;
}

export interface RequestsOverTime {
  name: string;
  total: number;
}

export interface LoginVsRegister {
  name: string;
  login: number;
  register: number;
}

export interface LogUser {
  id: number;
  username?: string | null;
  email?: string | null;
}

/** A log as returned by the logs list */
export interface LogEntry {
  id: number;
  documentId: string;
  action: string | null;
  method: string;
  url: string | null;
  statusCode: number | null;
  duration: number | null;
  ip: string | null;
  userAgent: string | null;
  apiToken: string | null;
  createdAt: string;
  user?: LogUser | null;
}

/** A log with all its stored data */
export interface LogDetails extends LogEntry {
  data: unknown;
  requestBody: unknown;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
}

export interface LogsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  method?: string;
  status?: string;
  start?: Date | string | null;
  end?: Date | string | null;
  sort?: string;
}
