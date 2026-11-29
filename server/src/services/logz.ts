import type { Core } from "@strapi/strapi";
import { omit } from "lodash";
import config from "../config";
import type { LogzConfig } from "../config/types";
import { buildLogRecord, shouldSkip, type LogContext, type LogOptions } from "../utils/log";
import { getRetentionCutoff } from "../utils/retention";
import { getPaginationInfo, isPagedPagination, shouldCount, transformPaginationResponse } from "./pagination";

type Params = Record<string, any>;

function getFetchParams(params: Params = {}): any {
  return {
    status: "published",
    ...params,
  };
}
const pluginUID = `plugin::${config.pluginName}.${config.pluginName}` as const;

/**
 * Delete the logs created before a date, in batches so large tables are not locked for long.
 */
const deleteBefore = async (strapi: Core.Strapi, date: Date | string, batchSize = 1000) => {
  const cutoff = new Date(date).toISOString();
  const query = strapi.db.query(pluginUID as any);
  let deleted = 0;
  // Hard limit on the number of batches so a single run can never loop forever
  for (let i = 0; i < 10_000; i++) {
    const batch = await query.findMany({
      select: ["id"],
      where: { createdAt: { $lt: cutoff } },
      orderBy: { id: "asc" },
      limit: batchSize,
    });
    if (!batch.length) break;
    const result = await query.deleteMany({ where: { id: { $in: batch.map((l: any) => l.id) } } });
    deleted += result?.count ?? batch.length;
    if (batch.length < batchSize) break;
  }
  return deleted;
};

const service = ({ strapi }: { strapi: Core.Strapi }) => ({
  /**
   * Create a new log for a request.
   *
   * @param ctx The Koa context of the request. Defaults to the current request context.
   * @param options Extra information about the request (e.g. its duration)
   * @returns The created log, or `null` when the request was skipped or could not be logged
   */
  async create(ctx?: LogContext, options: Omit<LogOptions, "config"> = {}) {
    // Everything read from the context is read synchronously so this can safely run
    // after the response was sent.
    const context = ctx ?? (strapi.requestContext.get() as unknown as LogContext | undefined);
    if (!context) return null;

    const configData = strapi.config.get<Partial<LogzConfig>>(`plugin::${config.pluginName}`, {});
    if (shouldSkip(context.state?.route, configData)) return null;

    let record: ReturnType<typeof buildLogRecord>;
    try {
      record = buildLogRecord(context, { ...options, config: configData });
    } catch (error) {
      strapi.log.error(`[logz] Could not build log for ${context.method} ${context.url}`);
      strapi.log.error(error);
      return null;
    }

    try {
      return await strapi.db.query(pluginUID as any).create({ data: record });
    } catch (error) {
      strapi.log.error(`[logz] Could not save log for ${context.method} ${context.url}`);
      strapi.log.error(error);
      return null;
    }
  },
  /**
   * Find all logz
   */
  async find(query: Params) {
    const fetchParams = getFetchParams(query);

    const paginationInfo = getPaginationInfo(fetchParams);
    const isPaged = isPagedPagination(fetchParams.pagination);
    const results = await strapi.documents(pluginUID as any).findMany({
      ...fetchParams,
      ...paginationInfo,
    });

    if (shouldCount(fetchParams)) {
      const count = await strapi.documents(pluginUID as any).count({ ...fetchParams, ...paginationInfo });

      if (typeof count !== "number") {
        throw new Error("Count should be a number");
      }

      return {
        results,
        pagination: transformPaginationResponse(paginationInfo, count, isPaged),
      };
    }

    return {
      results,
      pagination: transformPaginationResponse(paginationInfo, undefined, isPaged),
    };
  },
  /**
   * Find one logz by the id or documentId
   */
  async findOne(id: string | number, query: Params = {}) {
    // Only selection params (fields, populate, ...) apply to a single entry
    const params = omit(getFetchParams(query), [
      "filters",
      "where",
      "sort",
      "orderBy",
      "pagination",
      "page",
      "pageSize",
      "start",
      "limit",
    ]);
    const documents = strapi.documents(pluginUID as any);
    // Numeric ids are looked up by `id` first. Comparing a non numeric documentId against the
    // integer `id` column fails on some databases (e.g. Postgres), so it is never done.
    if (/^\d+$/.test(String(id))) {
      const byId = await documents.findFirst({ ...params, filters: { id: Number(id) } } as any);
      if (byId) return byId;
    }
    return await documents.findOne({ ...params, documentId: String(id) } as any);
  },
  /**
   * Delete the logs created before a date, in batches so large tables are not locked for long.
   *
   * @returns The number of deleted logs
   */
  deleteBefore: (date: Date | string, batchSize = 1000) => deleteBefore(strapi, date, batchSize),
  /**
   * Delete the logs older than the `retentionDays` configuration.
   * Does nothing when `retentionDays` is not set.
   *
   * @returns The number of deleted logs
   */
  async applyRetention() {
    const configData = strapi.config.get<Partial<LogzConfig>>(`plugin::${config.pluginName}`, {});
    const cutoff = getRetentionCutoff(configData.retentionDays);
    if (!cutoff) return 0;
    const deleted = await deleteBefore(strapi, cutoff);
    if (deleted > 0) {
      strapi.log.info(`[logz] Deleted ${deleted} log(s) older than ${configData.retentionDays} day(s)`);
    }
    return deleted;
  },
  /**
   * Count the number of logs
   *
   * @param query Query params, e.g. `{ where: { method: "GET" } }`
   */
  async count(query: Params = {}) {
    return await strapi.db.query(pluginUID as any).count(query);
  },
});

export default service;
