import { describe, expect, it, vi } from "vitest";
import plugin from "../../server/src";
import config from "../../server/src/config";
import controller from "../../server/src/controllers/logz";
import routes from "../../server/src/routes";
import { createStrapiMock } from "./helpers";

describe("admin routes", () => {
  const adminRoutes = routes.admin.routes;

  it.each(adminRoutes.map((r) => [r.path, r]))("%s requires an authenticated admin", (_, route: any) => {
    expect(route.config?.auth).not.toBe(false);
    expect(route.config.policies).toContain("admin::isAuthenticatedAdmin");
    expect(route.config.policies).toContainEqual({
      name: "admin::hasPermissions",
      config: { actions: ["plugin::logz.menu-link"] },
    });
  });

  it("uses the permission action registered in bootstrap", async () => {
    const registerMany = vi.fn(async (actions: any[]) => actions);
    const strapi = {
      admin: { services: { permission: { actionProvider: { registerMany } } } },
      config: { get: () => ({}) },
    };
    await plugin.bootstrap({ strapi } as any);
    expect(registerMany).toHaveBeenCalledWith([
      expect.objectContaining({ uid: "menu-link", pluginName: "logz" }),
    ]);
  });
});

describe("route handlers", () => {
  const { strapi } = createStrapiMock();
  const handlers = controller({ strapi } as any);
  const allRoutes = [...routes.admin.routes, ...routes["content-api"].routes];

  it.each(allRoutes.map((r) => [`${r.method} ${r.path} -> ${r.handler}`, r.handler]))(
    "%s exists",
    (_, handler) => {
      const [controllerName, action] = handler.split(".");
      expect(controllerName).toBe("logz");
      expect(typeof handlers[action as keyof typeof handlers]).toBe("function");
    }
  );

  it("registers /:id last so it does not shadow the other content api routes", () => {
    const paths = routes["content-api"].routes.map((r) => r.path);
    expect(paths[paths.length - 1]).toBe("/:id");
  });
});

describe("config", () => {
  it("keeps the previous behaviour by default", () => {
    expect(config.default()).toEqual({
      skipList: [],
      skipEndpoints: [],
      retentionDays: null,
      logOwnRequests: false,
      logIpAddress: true,
      logRequestBody: false,
      redactKeys: [],
    });
  });

  it("accepts valid configurations", () => {
    expect(() => config.validator({})).not.toThrow();
    expect(() => config.validator(config.default())).not.toThrow();
    expect(() =>
      config.validator({
        skipList: ["car"],
        skipEndpoints: ["/auth/local"],
        retentionDays: 30,
        logOwnRequests: true,
        logIpAddress: false,
        logRequestBody: true,
        redactKeys: ["phone"],
      })
    ).not.toThrow();
    expect(() => config.validator({ retentionDays: null })).not.toThrow();
    expect(() => config.validator({ retentionDays: 0.5 })).not.toThrow();
  });

  it.each([
    [{ skipList: "car" }, "skipList"],
    [{ skipList: [1] }, "skipList"],
    [{ skipEndpoints: "/auth/local" }, "skipEndpoints"],
    [{ skipEndpoints: [null] }, "skipEndpoints"],
    [{ redactKeys: "phone" }, "redactKeys"],
    [{ retentionDays: 0 }, "retentionDays"],
    [{ retentionDays: -5 }, "retentionDays"],
    [{ retentionDays: "30" }, "retentionDays"],
    [{ retentionDays: Infinity }, "retentionDays"],
    [{ logOwnRequests: "yes" }, "logOwnRequests"],
    [{ logIpAddress: 1 }, "logIpAddress"],
    [{ logRequestBody: "true" }, "logRequestBody"],
  ])("rejects %j", (value, key) => {
    expect(() => config.validator(value as any)).toThrow(key);
  });
});
