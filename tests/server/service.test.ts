import { beforeEach, describe, expect, it } from "vitest";
import createService from "../../server/src/services/logz";
import { createCtx, createStrapiMock, setGlobalStrapi } from "./helpers";

const articleRoute = { path: "/articles", info: { apiName: "article" } };

describe("logz service", () => {
  let mock: ReturnType<typeof createStrapiMock>;
  let service: ReturnType<typeof createService>;

  beforeEach(() => {
    mock = createStrapiMock();
    setGlobalStrapi(mock.strapi);
    service = createService({ strapi: mock.strapi as any });
  });

  describe("create", () => {
    it("stores a log for the request", async () => {
      const ctx = createCtx({
        method: "POST",
        url: "/api/articles",
        status: 201,
        body: { data: { id: 1 } },
        state: { route: articleRoute, user: { id: 4 } },
      });
      await service.create(ctx);
      expect(mock.strapi.db.query).toHaveBeenCalledWith("plugin::logz.logz");
      expect(mock.dbQuery.create).toHaveBeenCalledWith({
        data: {
          method: "POST",
          url: "/api/articles",
          statusCode: 201,
          user: 4,
          action: "Created a new Article",
          data: { data: { id: 1 } },
          duration: null,
          ip: null,
          userAgent: null,
          apiToken: null,
          requestBody: null,
        },
      });
    });

    it("passes the options and the configuration to the record", async () => {
      mock.config["plugin::logz"] = { logRequestBody: true, redactKeys: ["secret"], logIpAddress: false };
      const ctx = createCtx({
        method: "POST",
        status: 201,
        request: { query: {}, ip: "1.2.3.4", body: { data: { title: "x", secret: "s" } } },
        state: { route: articleRoute },
      });
      await service.create(ctx, { duration: 42 });
      expect(mock.dbQuery.create.mock.calls[0][0].data).toMatchObject({
        duration: 42,
        ip: null,
        requestBody: { data: { title: "x" } },
      });
    });

    it("does not log the plugin's own requests by default", async () => {
      const ownRoute = { path: "/logz", info: { pluginName: "logz" } };
      await service.create(createCtx({ state: { route: ownRoute } }));
      expect(mock.dbQuery.create).not.toHaveBeenCalled();
      mock.config["plugin::logz"] = { logOwnRequests: true };
      await service.create(createCtx({ state: { route: ownRoute } }));
      expect(mock.dbQuery.create).toHaveBeenCalledOnce();
    });

    it("falls back to the current request context", async () => {
      const ctx = createCtx({ state: { route: articleRoute } });
      mock.strapi.requestContext.get.mockReturnValue(ctx as any);
      await service.create();
      expect(mock.dbQuery.create).toHaveBeenCalledOnce();
    });

    it("does nothing without a request context", async () => {
      expect(await service.create()).toBeNull();
      expect(mock.dbQuery.create).not.toHaveBeenCalled();
    });

    it("respects skipList and skipEndpoints", async () => {
      mock.config["plugin::logz"] = { skipList: ["article"], skipEndpoints: ["/auth/local"] };
      await service.create(createCtx({ state: { route: articleRoute } }));
      await service.create(
        createCtx({
          method: "POST",
          state: { route: { path: "/auth/local", info: { pluginName: "users-permissions" } } },
        })
      );
      expect(mock.dbQuery.create).not.toHaveBeenCalled();
    });

    it("never throws when the log cannot be saved", async () => {
      mock.dbQuery.create.mockRejectedValueOnce(new Error("db down"));
      await expect(service.create(createCtx({ state: { route: articleRoute } }))).resolves.toBeNull();
      expect(mock.strapi.log.error).toHaveBeenCalled();
    });
  });

  describe("findOne", () => {
    it("looks up numeric ids by id first", async () => {
      mock.documents.findFirst.mockResolvedValueOnce({ id: 5 } as any);
      const result = await service.findOne("5", { populate: ["user"], filters: { x: 1 } });
      expect(result).toEqual({ id: 5 });
      expect(mock.documents.findFirst).toHaveBeenCalledWith({
        status: "published",
        populate: ["user"],
        filters: { id: 5 },
      });
      expect(mock.documents.findOne).not.toHaveBeenCalled();
    });

    it("falls back to the documentId when no entry has that id", async () => {
      await service.findOne("5");
      expect(mock.documents.findOne).toHaveBeenCalledWith({ status: "published", documentId: "5" });
    });

    it("never compares a documentId against the numeric id column", async () => {
      await service.findOne("abc123xyz");
      expect(mock.documents.findFirst).not.toHaveBeenCalled();
      expect(mock.documents.findOne).toHaveBeenCalledWith({ status: "published", documentId: "abc123xyz" });
    });
  });

  describe("retention", () => {
    it("deletes old logs in batches", async () => {
      const ids = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
      mock.dbQuery.findMany
        .mockResolvedValueOnce(ids.slice(0, 2))
        .mockResolvedValueOnce(ids.slice(2, 4))
        .mockResolvedValueOnce(ids.slice(4));
      const deleted = await service.deleteBefore("2025-01-01T00:00:00.000Z", 2);
      expect(deleted).toBe(5);
      expect(mock.dbQuery.findMany).toHaveBeenCalledTimes(3);
      expect(mock.dbQuery.findMany).toHaveBeenCalledWith({
        select: ["id"],
        where: { createdAt: { $lt: "2025-01-01T00:00:00.000Z" } },
        orderBy: { id: "asc" },
        limit: 2,
      });
      expect(mock.dbQuery.deleteMany).toHaveBeenCalledWith({ where: { id: { $in: [1, 2] } } });
      expect(mock.dbQuery.deleteMany).toHaveBeenCalledTimes(3);
    });

    it("stops when there is nothing to delete", async () => {
      expect(await service.deleteBefore(new Date())).toBe(0);
      expect(mock.dbQuery.deleteMany).not.toHaveBeenCalled();
    });

    it("does nothing when retentionDays is not set", async () => {
      expect(await service.applyRetention()).toBe(0);
      expect(mock.dbQuery.findMany).not.toHaveBeenCalled();
    });

    it("deletes logs older than retentionDays", async () => {
      mock.config["plugin::logz"] = { retentionDays: 30 };
      mock.dbQuery.findMany.mockResolvedValueOnce([{ id: 1 }]);
      const before = Date.now();
      expect(await service.applyRetention()).toBe(1);
      const cutoff = new Date((mock.dbQuery.findMany.mock.calls[0][0] as any).where.createdAt.$lt).getTime();
      const expected = before - 30 * 24 * 60 * 60 * 1000;
      expect(Math.abs(cutoff - expected)).toBeLessThan(60 * 60 * 1000 + 1000); // DST tolerant
      expect(mock.strapi.log.info).toHaveBeenCalled();
    });
  });

  describe("count", () => {
    it("passes the query to the database", async () => {
      mock.dbQuery.count.mockResolvedValueOnce(12);
      expect(await service.count({ where: { method: "GET" } })).toBe(12);
      expect(mock.dbQuery.count).toHaveBeenCalledWith({ where: { method: "GET" } });
    });
  });

  describe("find", () => {
    it("paginates and counts the results", async () => {
      mock.documents.findMany.mockResolvedValueOnce([{ id: 1 }, { id: 2 }] as any);
      mock.documents.count.mockResolvedValueOnce(42);
      const result = await service.find({ pagination: { page: 2, pageSize: 2 } });
      expect(result.results).toHaveLength(2);
      expect(result.pagination).toEqual({ page: 2, pageSize: 2, pageCount: 21, total: 42 });
      expect(mock.documents.findMany).toHaveBeenCalledWith(expect.objectContaining({ start: 2, limit: 2 }));
    });
  });
});
