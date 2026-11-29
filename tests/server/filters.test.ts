import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { buildLogsQuery, MAX_PAGE_SIZE, MAX_SEARCH_LENGTH } from "../../server/src/utils/filters";

describe("buildLogsQuery", () => {
  it("returns the defaults", () => {
    expect(buildLogsQuery()).toEqual({
      where: {},
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      page: 1,
      pageSize: 25,
    });
  });

  it("filters by method (case insensitive) and ignores unknown methods", () => {
    expect(buildLogsQuery({ method: "post" }).where).toEqual({ $and: [{ method: "POST" }] });
    expect(buildLogsQuery({ method: "TRACE" }).where).toEqual({});
    expect(buildLogsQuery({ method: ["GET"] }).where).toEqual({});
  });

  it("filters by status class or exact status", () => {
    expect(buildLogsQuery({ status: "2xx" }).where).toEqual({
      $and: [{ statusCode: { $gte: 200, $lt: 300 } }],
    });
    expect(buildLogsQuery({ status: "5XX" }).where).toEqual({
      $and: [{ statusCode: { $gte: 500, $lt: 600 } }],
    });
    expect(buildLogsQuery({ status: "404" }).where).toEqual({ $and: [{ statusCode: 404 }] });
    expect(buildLogsQuery({ status: "999" }).where).toEqual({});
    expect(buildLogsQuery({ status: "abc" }).where).toEqual({});
  });

  it("filters by date range", () => {
    expect(buildLogsQuery({ start: "2025-01-01", end: "2025-01-31" }).where).toEqual({
      $and: [
        {
          createdAt: {
            $gte: dayjs("2025-01-01").startOf("day").toISOString(),
            $lte: dayjs("2025-01-31").endOf("day").toISOString(),
          },
        },
      ],
    });
  });

  it("throws on invalid dates", () => {
    expect(() => buildLogsQuery({ end: "tomorrow" })).toThrow("Invalid date");
  });

  it("searches the url, action, ip, api token and user", () => {
    const where = buildLogsQuery({ search: "  bob  " }).where as any;
    const contains = { $containsi: "bob" };
    expect(where.$and[0].$or).toEqual([
      { url: contains },
      { action: contains },
      { ip: contains },
      { apiToken: contains },
      { user: { email: contains } },
      { user: { username: contains } },
    ]);
  });

  it("limits the search length", () => {
    const where = buildLogsQuery({ search: "a".repeat(1000) }).where as any;
    expect(where.$and[0].$or[0].url.$containsi).toHaveLength(MAX_SEARCH_LENGTH);
  });

  it("combines filters", () => {
    const where = buildLogsQuery({ method: "GET", status: "4xx", search: "x" }).where as any;
    expect(where.$and).toHaveLength(3);
  });

  it("sorts by allowed fields only", () => {
    expect(buildLogsQuery({ sort: "duration:asc" }).orderBy).toEqual([{ duration: "asc" }, { id: "asc" }]);
    expect(buildLogsQuery({ sort: "statusCode" }).orderBy).toEqual([{ statusCode: "desc" }, { id: "desc" }]);
    expect(buildLogsQuery({ sort: "password:asc" }).orderBy).toEqual([{ createdAt: "asc" }, { id: "asc" }]);
  });

  it("validates pagination", () => {
    expect(buildLogsQuery({ page: "3", pageSize: "50" })).toMatchObject({ page: 3, pageSize: 50 });
    expect(buildLogsQuery({ page: "0", pageSize: "-1" })).toMatchObject({ page: 1, pageSize: 25 });
    expect(buildLogsQuery({ page: "abc", pageSize: "1.5" })).toMatchObject({ page: 1, pageSize: 25 });
    expect(buildLogsQuery({ pageSize: "10000" }).pageSize).toBe(MAX_PAGE_SIZE);
  });
});
