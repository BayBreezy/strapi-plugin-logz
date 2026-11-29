import dayjs from "dayjs";
import { describe, expect, it, vi } from "vitest";

// The admin runtime is only available inside the Strapi admin panel
vi.mock("@strapi/strapi/admin", () => ({ useFetchClient: vi.fn() }));
vi.mock("file-saver", () => ({ saveAs: vi.fn() }));

const { createLogzApi } = await import("../../admin/src/services");

const createGet = (data: unknown) => vi.fn(async () => ({ data: { data } }));

describe("createLogzApi", () => {
  it.each([
    ["requestsOverTime", "/logz/requests-over-time"],
    ["loginVsRegister", "/logz/login-vs-register"],
    ["mostAccessed", "/logz/most-accessed"],
  ] as const)("%s calls %s with the period", async (method, url) => {
    const get = createGet([{ name: "Monday", total: 1 }]);
    const api = createLogzApi(get as any);
    expect(await api[method]("month")).toEqual([{ name: "Monday", total: 1 }]);
    expect(get).toHaveBeenCalledWith(url, { params: { filterBy: "month" } });
  });

  it("defaults the period to week", async () => {
    const get = createGet([]);
    await createLogzApi(get as any).requestsOverTime();
    expect(get).toHaveBeenCalledWith("/logz/requests-over-time", { params: { filterBy: "week" } });
  });

  it("gets the dashboard totals", async () => {
    const totals = {
      totalRequests: 1,
      totalLoginRequests: 2,
      totalRegisterRequests: 3,
      totalErrorRequests: 4,
    };
    const get = createGet(totals);
    expect(await createLogzApi(get as any).getDashboardTotals()).toEqual(totals);
    expect(get).toHaveBeenCalledWith("/logz/dashboard-totals");
  });

  describe("getLogs", () => {
    it("sends the filters and leaves out empty ones", async () => {
      const response = { data: [{ id: 1 }], pagination: { page: 1, pageSize: 25, pageCount: 1, total: 1 } };
      const get = vi.fn(async () => ({ data: response }));
      const start = new Date(2025, 0, 1, 15, 30);
      const result = await createLogzApi(get as any).getLogs({
        page: 2,
        pageSize: 50,
        search: "",
        method: "POST",
        status: undefined,
        start,
        end: null,
        sort: "duration:desc",
      });
      expect(result).toEqual(response);
      expect(get).toHaveBeenCalledWith("/logz/logs", {
        params: {
          page: 2,
          pageSize: 50,
          method: "POST",
          sort: "duration:desc",
          start: dayjs(start).startOf("day").toISOString(),
        },
      });
    });

    it("works without parameters", async () => {
      const get = vi.fn(async () => ({ data: { data: [], pagination: {} } }));
      await createLogzApi(get as any).getLogs();
      expect(get).toHaveBeenCalledWith("/logz/logs", { params: {} });
    });
  });

  it("gets the details of a log", async () => {
    const get = createGet({ id: 3, data: { a: 1 } });
    expect(await createLogzApi(get as any).getLog(3)).toEqual({ id: 3, data: { a: 1 } });
    expect(get).toHaveBeenCalledWith("/logz/logs/3");
  });

  describe("downloadLogs", () => {
    it("requests whole days and saves the CSV", async () => {
      const get = createGet({ fileName: "logs-2025-01-31.csv", csv: "ID\n1" });
      const save = vi.fn();
      const start = new Date(2025, 0, 1, 15, 30);
      const end = new Date(2025, 0, 31, 8, 0);
      await createLogzApi(get as any, save).downloadLogs({ start, end });

      expect(get).toHaveBeenCalledWith("/logz/download", {
        params: {
          start: dayjs(start).startOf("day").toISOString(),
          end: dayjs(end).endOf("day").toISOString(),
        },
      });
      expect(save).toHaveBeenCalledOnce();
      const [blob, fileName] = save.mock.calls[0];
      expect(fileName).toBe("logs-2025-01-31.csv");
      expect(blob).toBeInstanceOf(Blob);
      expect(await (blob as Blob).text()).toBe("ID\n1");
    });

    it("leaves out missing bounds", async () => {
      const get = createGet({ fileName: "x.csv", csv: "" });
      await createLogzApi(get as any, vi.fn()).downloadLogs({ start: null, end: undefined });
      expect(get).toHaveBeenCalledWith("/logz/download", { params: {} });
    });

    it("propagates request errors", async () => {
      const get = vi.fn(async () => {
        throw new Error("Forbidden");
      });
      const save = vi.fn();
      await expect(createLogzApi(get as any, save).downloadLogs({})).rejects.toThrow("Forbidden");
      expect(save).not.toHaveBeenCalled();
    });
  });
});
