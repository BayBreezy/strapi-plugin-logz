import { Readable } from "node:stream";
import { errors } from "@strapi/utils";
import dayjs from "dayjs";
import { beforeEach, describe, expect, it } from "vitest";
import createController, { LOGIN_FILTER, REGISTER_FILTER } from "../../server/src/controllers/logz";
import { createCtx, createStrapiMock, setGlobalStrapi } from "./helpers";

describe("logz controller", () => {
  let mock: ReturnType<typeof createStrapiMock>;
  let controller: ReturnType<typeof createController>;

  beforeEach(() => {
    mock = createStrapiMock();
    setGlobalStrapi(mock.strapi);
    controller = createController({ strapi: mock.strapi as any });
  });

  describe("dashboardTotals", () => {
    it("returns the totals", async () => {
      mock.dbQuery.count.mockImplementation(async ({ where }: any) => {
        if (where.action?.$eq === "Logged in") return 3;
        if (where.action?.$eq === "Account created") return 2;
        if (where.statusCode) return 5;
        return 100;
      });
      const ctx = createCtx();
      await controller.dashboardTotals(ctx);
      expect(ctx.body).toEqual({
        data: { totalRequests: 100, totalLoginRequests: 3, totalRegisterRequests: 2, totalErrorRequests: 5 },
      });
      expect(mock.dbQuery.count).toHaveBeenCalledWith({ where: { statusCode: { $gte: 400 } } });
    });

    it("matches login and register logs exactly", () => {
      // `$containsi: "Logged"` would also match e.g. "Fetch Logged Item(s)"
      expect(LOGIN_FILTER).toEqual({ action: { $eq: "Logged in" } });
      expect(REGISTER_FILTER).toEqual({ action: { $eq: "Account created" } });
    });
  });

  describe("requestOverTime", () => {
    it.each(["week", "month", undefined, "invalid"])(
      "returns 7 buckets for filterBy=%s",
      async (filterBy) => {
        mock.dbQuery.count.mockResolvedValue(4);
        const ctx = createCtx({ query: { filterBy } });
        await controller.requestOverTime(ctx);
        const data = (ctx.body as any).data;
        expect(data).toHaveLength(7);
        expect(data[0]).toEqual({ name: expect.any(String), total: 4 });
        expect(data[0].name).toBe(dayjs().format(filterBy === "month" ? "MMMM" : "dddd"));
      }
    );

    it("filters each bucket with an inclusive range", async () => {
      await controller.requestOverTime(createCtx({ query: { filterBy: "week" } }));
      const { where } = mock.dbQuery.count.mock.calls[0][0] as any;
      expect(where.createdAt).toEqual({
        $gte: dayjs().startOf("day").toISOString(),
        $lte: dayjs().endOf("day").toISOString(),
      });
    });
  });

  describe("loginVsRegister", () => {
    it("returns login and register counts per bucket", async () => {
      mock.dbQuery.count.mockImplementation(async ({ where }: any) =>
        where.action?.$eq === "Logged in" ? 2 : 1
      );
      const ctx = createCtx({ query: { filterBy: "month" } });
      await controller.loginVsRegister(ctx);
      const data = (ctx.body as any).data;
      expect(data).toHaveLength(7);
      expect(data[0]).toEqual({ name: dayjs().format("MMMM"), login: 2, register: 1 });
    });
  });

  describe("mostAccessed", () => {
    it("returns the totals per type of request", async () => {
      const ctx = createCtx({ query: { filterBy: "week" } });
      await controller.mostAccessed(ctx);
      expect((ctx.body as any).data.map((d: any) => d.name)).toEqual([
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "Logged in",
        "Account created",
      ]);
      // POST requests exclude logins and registrations, which are shown separately
      const postCall = mock.dbQuery.count.mock.calls.find(([q]: any) => q.where.method === "POST") as any;
      expect(postCall[0].where.action).toEqual({ $notIn: ["Logged in", "Account created"] });
      // The range covers the 7 days shown on the other charts
      expect(postCall[0].where.createdAt).toEqual({
        $gte: dayjs().subtract(6, "day").startOf("day").toISOString(),
        $lte: dayjs().endOf("day").toISOString(),
      });
    });
  });

  describe("download", () => {
    const logs = [
      {
        id: 1,
        documentId: "doc1",
        action: "Logged in",
        method: "POST",
        url: "/api/auth/local",
        statusCode: 200,
        user: { id: 1, username: "bob", email: "bob@example.com" },
        data: { user: { id: 1 } },
        createdAt: "2025-01-15T10:00:00.000Z",
        updatedAt: "2025-01-15T10:00:00.000Z",
      },
    ];

    const readStream = async (body: unknown) => {
      expect(body).toBeInstanceOf(Readable);
      let text = "";
      for await (const chunk of body as Readable) text += chunk;
      return text;
    };

    it("streams a CSV file (content api)", async () => {
      mock.dbQuery.findMany.mockResolvedValueOnce(logs as any);
      const ctx = createCtx({ query: { start: "2025-01-01", end: "2025-01-31" } });
      await controller.download(ctx);
      expect(ctx.headers["Content-Type"]).toBe("text/csv; charset=utf-8");
      expect(ctx.headers["Content-Disposition"]).toMatch(
        /^attachment; filename="logs-\d{4}-\d{2}-\d{2}\.csv"$/
      );
      const csv = await readStream(ctx.body);
      expect(csv).toContain("ID,Document ID,Action,Method,URL,Status Code,User,Data,Created At,Updated At");
      expect(csv).toContain("bob@example.com");
      expect(mock.dbQuery.findMany).toHaveBeenCalledWith({
        where: {
          createdAt: {
            $gte: dayjs("2025-01-01").startOf("day").toISOString(),
            $lte: dayjs("2025-01-31").endOf("day").toISOString(),
          },
        },
        populate: { user: { select: ["id", "username", "email"] } },
        orderBy: { id: "desc" },
        limit: 500,
      });
    });

    it("downloads everything when no range is given", async () => {
      const ctx = createCtx();
      await controller.download(ctx);
      await readStream(ctx.body);
      expect(mock.dbQuery.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {} }));
    });

    it("accepts a single bound", async () => {
      const ctx = createCtx({ query: { start: "2025-01-15T00:00:00.000Z" } });
      await controller.download(ctx);
      await readStream(ctx.body);
      expect(mock.dbQuery.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { createdAt: { $gte: "2025-01-15T00:00:00.000Z" } } })
      );
    });

    it("pages through the logs with the id as a cursor", async () => {
      const page = (from: number, count: number) =>
        Array.from({ length: count }, (_, i) => ({ ...logs[0], id: from - i }));
      mock.dbQuery.findMany.mockResolvedValueOnce(page(1000, 500)).mockResolvedValueOnce(page(500, 10));
      const ctx = createCtx({ query: { start: "2025-01-01" } });
      await controller.download(ctx);
      const csv = await readStream(ctx.body);
      expect(csv.trim().split("\n")).toHaveLength(511);
      expect(mock.dbQuery.findMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          where: { createdAt: { $gte: dayjs("2025-01-01").startOf("day").toISOString() }, id: { $lt: 501 } },
        })
      );
    });

    it("rejects invalid dates", async () => {
      await expect(controller.download(createCtx({ query: { start: "nope" } }))).rejects.toBeInstanceOf(
        errors.ValidationError
      );
    });

    it("wraps the CSV in JSON for the admin panel", async () => {
      mock.dbQuery.findMany.mockResolvedValueOnce(logs as any);
      const ctx = createCtx();
      await controller.adminDownload(ctx);
      const body = ctx.body as any;
      expect(body.data.fileName).toMatch(/^logs-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(body.data.csv).toContain("bob@example.com");
    });
  });

  describe("admin logs", () => {
    it("lists the logs with filters and pagination", async () => {
      mock.dbQuery.findPage.mockResolvedValueOnce({
        results: [{ id: 1 }],
        pagination: { page: 2, pageSize: 10, pageCount: 3, total: 21 },
      });
      const ctx = createCtx({ query: { page: "2", pageSize: "10", method: "post", status: "4xx" } });
      await controller.adminFindLogs(ctx);
      expect(ctx.body).toEqual({
        data: [{ id: 1 }],
        pagination: { page: 2, pageSize: 10, pageCount: 3, total: 21 },
      });
      const params = mock.dbQuery.findPage.mock.calls[0][0] as any;
      expect(params.page).toBe(2);
      expect(params.pageSize).toBe(10);
      expect(params.where.$and).toEqual([{ method: "POST" }, { statusCode: { $gte: 400, $lt: 500 } }]);
      // The stored data is only returned by the details endpoint
      expect(params.select).not.toContain("data");
      expect(params.select).not.toContain("requestBody");
    });

    it("rejects invalid dates", async () => {
      await expect(controller.adminFindLogs(createCtx({ query: { start: "nope" } }))).rejects.toBeInstanceOf(
        errors.ValidationError
      );
    });

    it("returns the details of a log", async () => {
      mock.dbQuery.findOne.mockResolvedValueOnce({ id: 4, data: { a: 1 } });
      const ctx = createCtx({ params: { id: "4" } });
      await controller.adminFindLog(ctx);
      expect(ctx.body).toEqual({ data: { id: 4, data: { a: 1 } } });
      expect(mock.dbQuery.findOne).toHaveBeenCalledWith({
        where: { id: 4 },
        populate: { user: { select: ["id", "username", "email"] } },
      });
    });

    it.each(["abc", "0", "-1", "1.5"])("returns a 404 for the invalid id %s", async (id) => {
      const ctx = createCtx({ params: { id } });
      await controller.adminFindLog(ctx);
      expect(ctx.status).toBe(404);
      expect(mock.dbQuery.findOne).not.toHaveBeenCalled();
    });

    it("returns a 404 when the log does not exist", async () => {
      const ctx = createCtx({ params: { id: "99" } });
      await controller.adminFindLog(ctx);
      expect(ctx.status).toBe(404);
    });
  });

  describe("find / findOne", () => {
    it("returns the paginated logs", async () => {
      mock.services.logz = {
        find: async () => ({ results: [{ id: 1 }], pagination: { page: 1, pageSize: 25, total: 1 } }),
      };
      const ctx = createCtx({ query: {} });
      await controller.find(ctx);
      expect(ctx.body).toEqual({ data: [{ id: 1 }], pagination: { page: 1, pageSize: 25, total: 1 } });
      expect(mock.strapi.contentAPI.validate.query).toHaveBeenCalled();
    });

    it("returns one log", async () => {
      mock.services.logz = { findOne: async (id: string) => ({ id: Number(id) }) };
      const ctx = createCtx({ params: { id: "3" } });
      await controller.findOne(ctx);
      expect(ctx.body).toEqual({ data: { id: 3 } });
    });

    it("returns a 404 when the log does not exist", async () => {
      mock.services.logz = { findOne: async () => null };
      const ctx = createCtx({ params: { id: "3" } });
      await controller.findOne(ctx);
      expect(ctx.notFound).toHaveBeenCalled();
      expect(ctx.status).toBe(404);
    });
  });
});
