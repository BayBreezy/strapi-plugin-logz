import { Readable } from "node:stream";
import type { Core } from "@strapi/strapi";
import { errors } from "@strapi/utils";
import dayjs from "dayjs";
import defu from "defu";
import config from "../config";
import { CSV_KEYS, generateCsv, generateCsvChunks } from "../utils/csv";
import {
  createdAtBetween,
  getPeriodRange,
  getTimeBuckets,
  parseDateParam,
  parseFilterBy,
} from "../utils/dates";
import { buildLogsQuery, LIST_FIELDS, USER_POPULATE } from "../utils/filters";

export { CSV_KEYS };

const pluginUID = `plugin::${config.pluginName}.${config.pluginName}` as const;

/** Filters used to identify login & register logs */
export const LOGIN_FILTER = { action: { $eq: "Logged in" } };
export const REGISTER_FILTER = { action: { $eq: "Account created" } };
const NOT_AUTH_FILTER = { action: { $notIn: ["Logged in", "Account created"] } };

const controller = ({ strapi }: { strapi: Core.Strapi }) => {
  const getSchema = () => strapi.getModel(pluginUID as any);
  const sanitizeOutput = (data: any, ctx: any) =>
    strapi.contentAPI.sanitize.output(data, getSchema(), { auth: ctx.state?.auth });
  const validateQuery = (query: any, ctx: any) =>
    strapi.contentAPI.validate.query(query, getSchema(), { auth: ctx.state?.auth });
  const sanitizeQuery = (query: any, ctx: any) =>
    strapi.contentAPI.sanitize.query(query, getSchema(), { auth: ctx.state?.auth });
  const count = (where: Record<string, unknown> = {}) => strapi.db.query(pluginUID as any).count({ where });

  /**
   * Parse the `start` and `end` query parameters.
   *
   * They accept a date (`YYYY-MM-DD`, expanded to the whole day) or a full ISO timestamp.
   * Either can be omitted to leave that side of the range open.
   */
  const getDateRange = (ctx: any) => {
    try {
      return createdAtBetween(
        parseDateParam(ctx.query?.start, "start"),
        parseDateParam(ctx.query?.end, "end")
      );
    } catch (e: any) {
      throw new errors.ValidationError(e.message);
    }
  };

  /** Load a batch of logs for the CSV export, newest first, using the id as a cursor */
  const csvBatchFetcher = (range: Record<string, unknown>) => (beforeId: number | undefined, limit: number) =>
    strapi.db.query(pluginUID as any).findMany({
      where: beforeId === undefined ? range : { ...range, id: { $lt: beforeId } },
      populate: USER_POPULATE,
      orderBy: { id: "desc" },
      limit,
    });

  const getFileName = () => `logs-${dayjs().format("YYYY-MM-DD")}.csv`;

  return {
    /**
     * Download the logs as a CSV file (content API).
     *
     * The file is streamed, so large exports are never loaded into memory at once.
     * Accepts `start` and `end` query parameters to filter the logs by date.
     */
    async download(ctx) {
      const range = getDateRange(ctx);
      ctx.set("Content-Type", "text/csv; charset=utf-8");
      ctx.set("Content-Disposition", `attachment; filename="${getFileName()}"`);
      ctx.body = Readable.from(generateCsvChunks(csvBatchFetcher(range), (d) => sanitizeOutput(d, ctx)));
    },
    /**
     * Export the logs as CSV for the admin panel.
     *
     * The CSV is wrapped in JSON because the admin fetch client of older Strapi 5 releases
     * can only parse JSON responses.
     */
    async adminDownload(ctx) {
      const range = getDateRange(ctx);
      const schema = getSchema();
      const csv = await generateCsv(csvBatchFetcher(range), (d) =>
        strapi.contentAPI.sanitize.output(d, schema)
      );
      ctx.body = { data: { fileName: getFileName(), csv } };
    },
    /**
     * List the logs for the admin panel, with filters, search, sorting and pagination.
     *
     * See `buildLogsQuery` for the supported query parameters.
     */
    async adminFindLogs(ctx) {
      let query: ReturnType<typeof buildLogsQuery>;
      try {
        query = buildLogsQuery(ctx.query ?? {});
      } catch (e: any) {
        throw new errors.ValidationError(e.message);
      }
      const { results, pagination } = await strapi.db.query(pluginUID as any).findPage({
        select: LIST_FIELDS,
        populate: USER_POPULATE,
        where: query.where,
        orderBy: query.orderBy,
        page: query.page,
        pageSize: query.pageSize,
      });
      ctx.body = { data: results, pagination };
    },
    /**
     * Get all the details of one log for the admin panel
     */
    async adminFindLog(ctx) {
      const id = Number(ctx.params?.id);
      if (!Number.isInteger(id) || id <= 0) return ctx.notFound("Log not found");
      const log = await strapi.db.query(pluginUID as any).findOne({
        where: { id },
        populate: USER_POPULATE,
      });
      if (!log) return ctx.notFound("Log not found");
      ctx.body = { data: log };
    },
    /**
     * Find all logs
     */
    async find(ctx) {
      await validateQuery(ctx.query, ctx);
      const sanitizedQuery = await sanitizeQuery(ctx.query, ctx);
      const query: any = defu({}, sanitizedQuery, { orderBy: { createdAt: "desc" } });
      let { results, pagination } = await strapi.plugin(config.pluginName).service("logz").find(query);
      results = await Promise.all(results.map((d) => sanitizeOutput(d, ctx)));
      ctx.body = { data: results, pagination };
    },
    /**
     * Find one log
     */
    async findOne(ctx) {
      await validateQuery(ctx.query, ctx);
      const sanitizedQuery = await sanitizeQuery(ctx.query, ctx);
      let data = await strapi
        .plugin(config.pluginName)
        .service("logz")
        .findOne(ctx.params?.id ?? ctx.request.params.id, sanitizedQuery);

      if (!data) {
        return ctx.notFound("Log not found");
      }
      data = await sanitizeOutput(data, ctx);
      ctx.body = { data };
    },
    /**
     * Get the total number of requests, login requests, register requests, and error requests for the dashboard
     */
    async dashboardTotals(ctx) {
      const [totalRequests, totalLoginRequests, totalRegisterRequests, totalErrorRequests] =
        await Promise.all([
          count(),
          count(LOGIN_FILTER),
          count(REGISTER_FILTER),
          count({ statusCode: { $gte: 400 } }),
        ]);
      ctx.body = {
        data: { totalRequests, totalLoginRequests, totalRegisterRequests, totalErrorRequests },
      };
    },
    /**
     * Get the total number of requests over time based on the filterBy query parameter
     *
     * filterBy: `week` | `month`
     */
    async requestOverTime(ctx) {
      const buckets = getTimeBuckets(parseFilterBy(ctx.query?.filterBy));
      const data = await Promise.all(
        buckets.map(async ({ name, start, end }) => ({
          name,
          total: await count(createdAtBetween(start, end)),
        }))
      );
      ctx.body = { data };
    },
    /**
     * Get the total number of logins vs register requests over time based on the filterBy query parameter
     *
     * filterBy: `week` | `month`
     */
    async loginVsRegister(ctx) {
      const buckets = getTimeBuckets(parseFilterBy(ctx.query?.filterBy));
      const data = await Promise.all(
        buckets.map(async ({ name, start, end }) => {
          const range = createdAtBetween(start, end);
          const [login, register] = await Promise.all([
            count({ ...range, ...LOGIN_FILTER }),
            count({ ...range, ...REGISTER_FILTER }),
          ]);
          return { name, login, register };
        })
      );
      ctx.body = { data };
    },
    /**
     * Get the total number of GET, POST, PUT, PATCH, DELETE, "Logged in" & "Account created" requests
     * for the period selected with the filterBy query parameter
     *
     * filterBy: `week` | `month`
     */
    async mostAccessed(ctx) {
      const { start, end } = getPeriodRange(parseFilterBy(ctx.query?.filterBy));
      const range = createdAtBetween(start, end);
      const [get, post, put, patch, del, login, register] = await Promise.all([
        count({ ...range, method: "GET" }),
        count({ ...range, method: "POST", ...NOT_AUTH_FILTER }),
        count({ ...range, method: "PUT" }),
        count({ ...range, method: "PATCH" }),
        count({ ...range, method: "DELETE" }),
        count({ ...range, ...LOGIN_FILTER }),
        count({ ...range, ...REGISTER_FILTER }),
      ]);

      ctx.body = {
        data: [
          { name: "GET", total: get },
          { name: "POST", total: post },
          { name: "PUT", total: put },
          { name: "PATCH", total: patch },
          { name: "DELETE", total: del },
          { name: "Logged in", total: login },
          { name: "Account created", total: register },
        ],
      };
    },
  };
};

export default controller;
