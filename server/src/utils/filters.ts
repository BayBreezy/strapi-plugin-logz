import { createdAtBetween, parseDateParam } from "./dates";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export const STATUS_CLASSES = ["2xx", "3xx", "4xx", "5xx"] as const;
export const SORTABLE_FIELDS = ["createdAt", "statusCode", "duration", "method"] as const;
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
export const MAX_SEARCH_LENGTH = 200;

/** Fields returned by the logs list (the stored data is only returned by the details endpoint) */
export const LIST_FIELDS = [
  "id",
  "documentId",
  "action",
  "method",
  "url",
  "statusCode",
  "duration",
  "ip",
  "userAgent",
  "apiToken",
  "createdAt",
];

export const USER_POPULATE = { user: { select: ["id", "username", "email"] } };

export interface LogsQuery {
  where: Record<string, unknown>;
  orderBy: Array<Record<string, "asc" | "desc">>;
  page: number;
  pageSize: number;
}

const toPositiveInt = (value: unknown, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const asString = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Build the database query for the admin logs list from the request query parameters.
 *
 * Supported parameters: `page`, `pageSize`, `search`, `method`, `status` (`2xx`, ..., or an exact code),
 * `start`, `end` (date or ISO timestamp), `sort` (`field:asc|desc`). Unknown values are ignored.
 *
 * @throws {Error} when `start` or `end` is not a valid date
 */
export const buildLogsQuery = (query: Record<string, unknown> = {}): LogsQuery => {
  const conditions: Record<string, unknown>[] = [];

  const method = asString(query.method).toUpperCase();
  if ((METHODS as readonly string[]).includes(method)) conditions.push({ method });

  const status = asString(query.status).toLowerCase();
  if ((STATUS_CLASSES as readonly string[]).includes(status)) {
    const min = Number(status[0]) * 100;
    conditions.push({ statusCode: { $gte: min, $lt: min + 100 } });
  } else if (/^[1-5]\d\d$/.test(status)) {
    conditions.push({ statusCode: Number(status) });
  }

  const range = createdAtBetween(parseDateParam(query.start, "start"), parseDateParam(query.end, "end"));
  if (Object.keys(range).length) conditions.push(range);

  const search = asString(query.search).slice(0, MAX_SEARCH_LENGTH);
  if (search) {
    const contains = { $containsi: search };
    conditions.push({
      $or: [
        { url: contains },
        { action: contains },
        { ip: contains },
        { apiToken: contains },
        { user: { email: contains } },
        { user: { username: contains } },
      ],
    });
  }

  const [sortField, sortOrder] = asString(query.sort).split(":");
  const field = (SORTABLE_FIELDS as readonly string[]).includes(sortField) ? sortField : "createdAt";
  const order = sortOrder === "asc" ? "asc" : "desc";

  return {
    where: conditions.length ? { $and: conditions } : {},
    // `id` keeps the order stable when several logs share the same value
    orderBy: [{ [field]: order }, { id: order }],
    page: toPositiveInt(query.page, 1),
    pageSize: Math.min(toPositiveInt(query.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE),
  };
};
