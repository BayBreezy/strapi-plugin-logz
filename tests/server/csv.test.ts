import { describe, expect, it, vi } from "vitest";
import { CSV_KEYS, generateCsv, generateCsvChunks } from "../../server/src/utils/csv";

const BOM = "﻿";
const log = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  documentId: `doc${id}`,
  action: "Fetch Article(s)",
  method: "GET",
  url: "/api/articles",
  statusCode: 200,
  user: null,
  data: { data: "1 record(s) fetched" },
  createdAt: "2025-01-15T10:00:00.000Z",
  updatedAt: "2025-01-15T10:00:00.000Z",
  ...extra,
});

/** Fake database returning `total` logs, newest (highest id) first */
const fakeFetcher = (total: number) =>
  vi.fn(async (beforeId: number | undefined, limit: number) => {
    const start = beforeId === undefined ? total : beforeId - 1;
    const ids = [];
    for (let id = start; id > 0 && ids.length < limit; id--) ids.push(id);
    return ids.map((id) => log(id));
  });

describe("CSV export", () => {
  it("keeps the original columns first and adds the new ones at the end", () => {
    expect(CSV_KEYS.slice(0, 10).map((k) => k.title)).toEqual([
      "ID",
      "Document ID",
      "Action",
      "Method",
      "URL",
      "Status Code",
      "User",
      "Data",
      "Created At",
      "Updated At",
    ]);
    expect(CSV_KEYS.slice(10).map((k) => k.field)).toEqual([
      "duration",
      "ip",
      "userAgent",
      "apiToken",
      "requestBody",
    ]);
  });

  it("returns only the header when there are no logs", async () => {
    const csv = await generateCsv(fakeFetcher(0));
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.trim().split("\n")).toHaveLength(1);
    expect(csv).toContain("ID,Document ID");
  });

  it("writes every log exactly once across batches, newest first", async () => {
    const fetcher = fakeFetcher(25);
    const csv = await generateCsv(fetcher, undefined, 10);
    const lines = csv.replace(BOM, "").split("\n");
    expect(lines[0]).toMatch(/^ID,/);
    const ids = lines.slice(1).map((l) => Number(l.split(",")[0]));
    expect(ids).toEqual(Array.from({ length: 25 }, (_, i) => 25 - i));
    // 10 + 10 + 5: the last batch is smaller, so no extra query is made
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls.map((c) => c[0])).toEqual([undefined, 16, 6]);
  });

  it("makes one extra query when the last batch is full", async () => {
    const fetcher = fakeFetcher(20);
    const csv = await generateCsv(fetcher, undefined, 10);
    expect(csv.trim().split("\n")).toHaveLength(21);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("writes the header and BOM only once", async () => {
    const csv = await generateCsv(fakeFetcher(30), undefined, 10);
    expect(csv.split(BOM)).toHaveLength(2);
    expect(csv.split("ID,Document ID")).toHaveLength(2);
  });

  it("yields one chunk per batch", async () => {
    const chunks: string[] = [];
    for await (const chunk of generateCsvChunks(fakeFetcher(25), undefined, 10)) chunks.push(chunk);
    expect(chunks).toHaveLength(3);
  });

  it("sanitizes every log", async () => {
    const sanitize = vi.fn(async (l: any) => ({ ...l, url: "[hidden]" }));
    const csv = await generateCsv(fakeFetcher(3), sanitize);
    expect(sanitize).toHaveBeenCalledTimes(3);
    expect(csv).not.toContain("/api/articles");
    expect(csv).toContain("[hidden]");
  });

  it("writes the user email, nested data and new fields", async () => {
    const fetcher = vi.fn(async () => [
      log(1, {
        user: { email: "bob@example.com" },
        data: { a: "x,y" },
        duration: 12,
        ip: "1.2.3.4",
        apiToken: "CI",
      }),
    ]);
    const csv = await generateCsv(fetcher);
    expect(csv).toContain("bob@example.com");
    expect(csv).toContain('"{""a"":""x,y""}"');
    expect(csv).toContain(",12,1.2.3.4,N/A,CI,N/A");
  });

  it("propagates database errors", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("db down");
    });
    await expect(generateCsv(fetcher)).rejects.toThrow("db down");
  });
});
