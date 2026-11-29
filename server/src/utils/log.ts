import { isPlainObject, startCase } from "lodash";
import type { LogzConfig } from "../config/types";

/** Name of this plugin, used to detect requests made to its own routes */
export const PLUGIN_NAME = "logz";

/** Minimal shape of the Strapi route attached to `ctx.state.route` */
export interface RouteInfo {
  path?: string;
  info?: { apiName?: string; pluginName?: string; type?: string };
}

/** Minimal shape of the Koa context fields this plugin reads */
export interface LogContext {
  method: string;
  url: string;
  status: number;
  body?: unknown;
  ip?: string;
  query?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
  state?: {
    route?: RouteInfo;
    user?: { id?: number | string } | null;
    auth?: { strategy?: { name?: string }; credentials?: { name?: string } | null } | null;
  };
  request?: { query?: Record<string, unknown>; body?: unknown; ip?: string };
  response?: { body?: unknown };
}

/** The record stored for each logged request */
export interface LogRecord {
  method: string;
  url: string;
  statusCode: number;
  user: number | string | null;
  action: string;
  data: unknown;
  duration: number | null;
  ip: string | null;
  userAgent: string | null;
  apiToken: string | null;
  requestBody: unknown;
}

/** Options used to build a log record */
export interface LogOptions {
  /** Time it took to handle the request, in milliseconds */
  duration?: number;
  /** Plugin configuration */
  config?: Partial<LogzConfig>;
}

/** Keys always removed from stored bodies (case insensitive) */
export const SENSITIVE_KEYS = [
  "jwt",
  "token",
  "refreshToken",
  "accessToken",
  "password",
  "passwordConfirmation",
  "currentPassword",
  "resetPasswordToken",
  "confirmationToken",
];

/** Request bodies larger than this (serialized) are replaced with a placeholder */
export const MAX_REQUEST_BODY_LENGTH = 10_000;
/** User agents are truncated to this length */
export const MAX_USER_AGENT_LENGTH = 512;
const MAX_DEPTH = 20;

export const LOGIN_ROUTE = "/auth/local";
export const REGISTER_ROUTE = "/auth/local/register";

/** Get the name of the API (or plugin) that handled the request */
export const getApiName = (route?: RouteInfo): string | undefined =>
  route?.info?.apiName || route?.info?.pluginName || undefined;

/** Check whether a route belongs to this plugin */
export const isOwnRoute = (route?: RouteInfo): boolean =>
  !route?.info?.apiName && route?.info?.pluginName === PLUGIN_NAME;

/**
 * Check whether a request should be skipped based on the plugin configuration
 */
export const shouldSkip = (route: RouteInfo | undefined, config: Partial<LogzConfig> = {}): boolean => {
  if (!config.logOwnRequests && isOwnRoute(route)) return true;
  const apiName = getApiName(route);
  if (apiName && Array.isArray(config.skipList) && config.skipList.includes(apiName)) return true;
  if (route?.path && Array.isArray(config.skipEndpoints) && config.skipEndpoints.includes(route.path)) {
    return true;
  }
  return false;
};

/**
 * Build a human readable description of the request
 */
export const getAction = (method: string, route?: RouteInfo): string => {
  if (route?.path === LOGIN_ROUTE) return "Logged in";
  if (route?.path === REGISTER_ROUTE) return "Account created";

  const rawName = getApiName(route);
  if (!rawName) return "Unknown";
  const apiName = startCase(rawName);

  switch (method.toUpperCase()) {
    case "GET":
      return `Fetch ${apiName}(s)`;
    case "POST":
      return `Created a new ${apiName}`;
    case "PUT":
    case "PATCH":
      return `Updated a ${apiName}`;
    case "DELETE":
      return `Deleted a ${apiName}`;
    default:
      return `Unknown action on ${apiName}`;
  }
};

/**
 * Remove the given keys (case insensitive) from a value, at any depth.
 * Non plain objects (dates, buffers, class instances, ...) are returned as they are.
 */
export const redact = (value: unknown, keys: string[] = SENSITIVE_KEYS): unknown => {
  const lowerKeys = new Set(keys.map((k) => k.toLowerCase()));
  const walk = (v: unknown, depth: number): unknown => {
    if (depth > MAX_DEPTH) return "[max depth reached]";
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    if (isPlainObject(v)) {
      const result: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(v as Record<string, unknown>)) {
        if (!lowerKeys.has(key.toLowerCase())) result[key] = walk(child, depth + 1);
      }
      return result;
    }
    return v;
  };
  return walk(value, 0);
};

/** All the keys removed from stored bodies for a configuration */
export const getRedactKeys = (config: Partial<LogzConfig> = {}) => [
  ...SENSITIVE_KEYS,
  ...(Array.isArray(config.redactKeys) ? config.redactKeys : []),
];

/** Count the records in a response body (`{ data: [] }` or a bare array) */
const countRecords = (body: unknown): number => {
  if (Array.isArray(body)) return body.length;
  const data = (body as { data?: unknown })?.data;
  return Array.isArray(data) ? data.length : 0;
};

/** Make a body safe to store in a JSON column */
const toStorableBody = (body: unknown, keys: string[]): unknown => {
  if (body === undefined || body === null) return null;
  if (Array.isArray(body) || isPlainObject(body)) return redact(body, keys);
  if (typeof body === "string" || typeof body === "number" || typeof body === "boolean") return body;
  // Streams, buffers and other non serializable bodies (e.g. file downloads)
  return "[non-JSON response body]";
};

/**
 * Get the data that should be stored alongside the log
 */
export const getLogData = (ctx: LogContext, config: Partial<LogzConfig> = {}): unknown => {
  const keys = getRedactKeys(config);
  const body = ctx.body !== undefined ? ctx.body : ctx.response?.body;
  // Errors: keep the error payload so it can be debugged
  if (ctx.status >= 400) return toStorableBody(body, keys);

  // A "find many" request (no route params). The full payload could be huge, so only store a summary
  const hasParams = ctx.state?.route?.path ? ctx.state.route.path.includes(":") : false;
  if (ctx.method.toUpperCase() === "GET" && !hasParams) {
    return {
      data: `${countRecords(body)} record(s) fetched`,
      query: ctx.request?.query ?? ctx.query ?? {},
    };
  }

  return toStorableBody(body, keys);
};

/**
 * Get the request body to store, when `logRequestBody` is enabled
 */
export const getRequestBody = (ctx: LogContext, config: Partial<LogzConfig> = {}): unknown => {
  if (!config.logRequestBody) return null;
  const body = ctx.request?.body;
  if (body === undefined || body === null || body === "") return null;
  if (isPlainObject(body) && Object.keys(body as object).length === 0) return null;

  const storable = Array.isArray(body) || isPlainObject(body) ? redact(body, getRedactKeys(config)) : body;
  if (typeof storable !== "string" && !Array.isArray(storable) && !isPlainObject(storable)) {
    return "[non-JSON request body]";
  }

  let length: number;
  try {
    length = typeof storable === "string" ? storable.length : JSON.stringify(storable).length;
  } catch {
    return "[non-JSON request body]";
  }
  if (length > MAX_REQUEST_BODY_LENGTH) return `[request body too large: ${length} characters]`;
  return storable;
};

/** Get a request header */
const getHeader = (ctx: LogContext, name: string): string | undefined => {
  const value = ctx.headers?.[name];
  return Array.isArray(value) ? value[0] : value;
};

/**
 * Names of the auth strategy used for API tokens.
 * Strapi renamed it from `api-token` to `content-api-token` in later 5.x releases.
 */
export const API_TOKEN_STRATEGIES = ["api-token", "content-api-token"];

/** Get the name of the API token used for the request, if any */
export const getApiTokenName = (ctx: LogContext): string | null => {
  const auth = ctx.state?.auth;
  if (!API_TOKEN_STRATEGIES.includes(auth?.strategy?.name ?? "")) return null;
  const name = auth?.credentials?.name;
  return typeof name === "string" && name ? name : null;
};

/**
 * Get the id of the user who made the request.
 *
 * Successful logins and registrations are not authenticated yet, so the user is taken from the response.
 */
export const getUserId = (ctx: LogContext): number | string | null => {
  const id = ctx.state?.user?.id;
  if (id !== undefined && id !== null) return id;
  const path = ctx.state?.route?.path;
  if ((path === LOGIN_ROUTE || path === REGISTER_ROUTE) && ctx.status < 400) {
    const body = (ctx.body !== undefined ? ctx.body : ctx.response?.body) as { user?: { id?: unknown } };
    const userId = body?.user?.id;
    if (typeof userId === "number" || (typeof userId === "string" && userId)) return userId;
  }
  return null;
};

/**
 * Build the log record for a request
 */
export const buildLogRecord = (ctx: LogContext, options: LogOptions = {}): LogRecord => {
  const config = options.config ?? {};
  const route = ctx.state?.route;
  const userAgent = getHeader(ctx, "user-agent");
  const ip = ctx.request?.ip ?? ctx.ip;
  return {
    method: ctx.method,
    url: ctx.url,
    statusCode: ctx.status,
    user: getUserId(ctx),
    action: getAction(ctx.method, route),
    data: getLogData(ctx, config),
    duration: typeof options.duration === "number" ? Math.max(0, Math.round(options.duration)) : null,
    ip: config.logIpAddress === false ? null : (ip ?? null),
    userAgent: userAgent ? userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
    apiToken: getApiTokenName(ctx),
    requestBody: getRequestBody(ctx, config),
  };
};

/**
 * Check if a url targets the content API (e.g. `/api/...`)
 */
export const isContentApiRequest = (url: string, prefix = "/api"): boolean => {
  if (!url) return false;
  const normalized = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  return url === normalized || url.startsWith(`${normalized}/`) || url.startsWith(`${normalized}?`);
};
