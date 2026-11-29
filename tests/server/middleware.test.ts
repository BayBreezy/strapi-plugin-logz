import { beforeEach, describe, expect, it, vi } from "vitest";
import middleware from "../../server/src/middlewares/requestLogger";
import { createCtx, createStrapiMock, setGlobalStrapi } from "./helpers";

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("request logger middleware", () => {
  let mock: ReturnType<typeof createStrapiMock>;
  let create: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mock = createStrapiMock();
    create = vi.fn(async () => null);
    mock.services.logz = { create };
    setGlobalStrapi(mock.strapi);
  });

  it("logs content api requests after the request was handled", async () => {
    const ctx = createCtx({ path: "/api/articles" });
    const next = vi.fn(async () => {
      expect(create).not.toHaveBeenCalled();
    });
    await middleware(ctx, next);
    await flush();
    expect(next).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledWith(ctx, { duration: expect.any(Number) });
  });

  it.each(["/admin/users", "/logz/download", "/apiary", "/uploads/a.png"])("ignores %s", async (path) => {
    await middleware(createCtx({ path, url: path }), async () => {});
    await flush();
    expect(create).not.toHaveBeenCalled();
  });

  it("uses the configured api prefix", async () => {
    mock.config["api.rest.prefix"] = "/v1";
    await middleware(createCtx({ path: "/v1/articles" }), async () => {});
    await middleware(createCtx({ path: "/api/articles" }), async () => {});
    await flush();
    expect(create).toHaveBeenCalledOnce();
  });

  it("measures how long the request took", async () => {
    await middleware(createCtx(), () => new Promise((resolve) => setTimeout(resolve, 30)));
    await flush();
    const [, { duration }] = create.mock.calls[0] as any;
    expect(duration).toBeGreaterThanOrEqual(25);
  });

  it("does not wait for the log to be saved", async () => {
    let release!: () => void;
    create.mockImplementation(() => new Promise<null>((resolve) => (release = () => resolve(null))));
    await middleware(createCtx(), async () => {});
    // The middleware resolved although the log is still being written
    await flush();
    expect(create).toHaveBeenCalledOnce();
    release();
  });

  it("never breaks the request when logging fails", async () => {
    create.mockRejectedValueOnce(new Error("boom"));
    await expect(middleware(createCtx(), async () => {})).resolves.toBeUndefined();
    await flush();
    expect(mock.strapi.log.error).toHaveBeenCalled();
  });

  it("propagates errors thrown by the request handler", async () => {
    await expect(
      middleware(createCtx(), async () => {
        throw new Error("handler failed");
      })
    ).rejects.toThrow("handler failed");
  });
});
