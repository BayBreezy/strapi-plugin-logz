import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  buildLogRecord,
  getAction,
  getApiName,
  getApiTokenName,
  getLogData,
  getRequestBody,
  getUserId,
  isContentApiRequest,
  isOwnRoute,
  MAX_REQUEST_BODY_LENGTH,
  MAX_USER_AGENT_LENGTH,
  redact,
  shouldSkip,
  type LogContext,
} from "../../server/src/utils/log";

const route = (path: string, apiName?: string, pluginName?: string) => ({
  path,
  info: { apiName, pluginName },
});

const ctx = (overrides: Partial<LogContext> = {}): LogContext => ({
  method: "GET",
  url: "/api/articles",
  status: 200,
  state: { route: route("/articles", "article") },
  request: { query: {} },
  ...overrides,
});

describe("getApiName", () => {
  it("prefers the api name, then the plugin name", () => {
    expect(getApiName(route("/articles", "article", "x"))).toBe("article");
    expect(getApiName(route("/auth/local", undefined, "users-permissions"))).toBe("users-permissions");
    expect(getApiName(undefined)).toBeUndefined();
  });
});

describe("getAction", () => {
  it.each([
    ["GET", "Fetch Blog Post(s)"],
    ["get", "Fetch Blog Post(s)"],
    ["POST", "Created a new Blog Post"],
    ["PUT", "Updated a Blog Post"],
    ["PATCH", "Updated a Blog Post"],
    ["DELETE", "Deleted a Blog Post"],
    ["OPTIONS", "Unknown action on Blog Post"],
  ])("describes a %s request", (method, expected) => {
    expect(getAction(method, route("/blog-posts", "blog-post"))).toBe(expected);
  });

  it("detects the login and register routes", () => {
    expect(getAction("POST", route("/auth/local", undefined, "users-permissions"))).toBe("Logged in");
    expect(getAction("POST", route("/auth/local/register", undefined, "users-permissions"))).toBe(
      "Account created"
    );
  });

  it("uses the plugin name for plugin routes", () => {
    expect(getAction("GET", route("/users", undefined, "users-permissions"))).toBe(
      "Fetch Users Permissions(s)"
    );
  });

  it("returns Unknown when no route matched (e.g. 404)", () => {
    expect(getAction("GET", undefined)).toBe("Unknown");
    expect(getAction("GET", { path: "/x" })).toBe("Unknown");
  });
});

describe("isOwnRoute", () => {
  it("detects the routes of this plugin", () => {
    expect(isOwnRoute(route("/logz", undefined, "logz"))).toBe(true);
    expect(isOwnRoute(route("/logz/:id", undefined, "logz"))).toBe(true);
    expect(isOwnRoute(route("/articles", "article"))).toBe(false);
    expect(isOwnRoute(route("/users", undefined, "users-permissions"))).toBe(false);
    // An API that happens to be called "logz" is not the plugin
    expect(isOwnRoute(route("/logz", "logz"))).toBe(false);
    expect(isOwnRoute(undefined)).toBe(false);
  });
});

describe("shouldSkip", () => {
  it("skips the plugin's own requests unless logOwnRequests is enabled", () => {
    const own = route("/logz", undefined, "logz");
    expect(shouldSkip(own)).toBe(true);
    expect(shouldSkip(own, { logOwnRequests: false })).toBe(true);
    expect(shouldSkip(own, { logOwnRequests: true })).toBe(false);
  });

  it("skips apis and plugins listed in skipList", () => {
    expect(shouldSkip(route("/cars", "car"), { skipList: ["car"] })).toBe(true);
    expect(
      shouldSkip(route("/users", undefined, "users-permissions"), { skipList: ["users-permissions"] })
    ).toBe(true);
    expect(shouldSkip(route("/articles", "article"), { skipList: ["car"] })).toBe(false);
  });

  it("skips route paths listed in skipEndpoints", () => {
    expect(
      shouldSkip(route("/auth/local", undefined, "users-permissions"), { skipEndpoints: ["/auth/local"] })
    ).toBe(true);
    expect(shouldSkip(route("/articles/:id", "article"), { skipEndpoints: ["/articles/:id"] })).toBe(true);
    expect(shouldSkip(route("/articles", "article"), { skipEndpoints: ["/articles/:id"] })).toBe(false);
  });

  it("does not skip when there is no configuration or route", () => {
    expect(shouldSkip(route("/articles", "article"))).toBe(false);
    expect(shouldSkip(undefined, { skipList: ["car"], skipEndpoints: ["/x"] })).toBe(false);
    expect(shouldSkip(route("/articles", "article"), { skipList: undefined })).toBe(false);
  });
});

describe("redact", () => {
  it("removes sensitive keys at any depth, case insensitively", () => {
    expect(
      redact({
        jwt: "a",
        user: { id: 1, Password: "b", nested: [{ resetPasswordToken: "c", ok: true }] },
        list: [{ token: "d", name: "x" }],
      })
    ).toEqual({ user: { id: 1, nested: [{ ok: true }] }, list: [{ name: "x" }] });
  });

  it("removes custom keys", () => {
    expect(redact({ phone: "1", PHONE: "2", name: "x" }, ["phone"])).toEqual({ name: "x" });
  });

  it("keeps non plain values as they are", () => {
    const date = new Date(0);
    expect(redact({ date, n: 1, s: "s", nil: null })).toEqual({ date, n: 1, s: "s", nil: null });
    expect(redact("text")).toBe("text");
  });

  it("stops at a maximum depth", () => {
    let deep: any = { value: 1 };
    for (let i = 0; i < 50; i++) deep = { child: deep };
    expect(JSON.stringify(redact(deep))).toContain("[max depth reached]");
  });
});

describe("getRequestBody", () => {
  const enabled = { logRequestBody: true };

  it("returns null when disabled or empty", () => {
    expect(getRequestBody(ctx({ request: { body: { a: 1 } } }))).toBeNull();
    expect(getRequestBody(ctx({ request: {} }), enabled)).toBeNull();
    expect(getRequestBody(ctx({ request: { body: {} } }), enabled)).toBeNull();
    expect(getRequestBody(ctx({ request: { body: "" } }), enabled)).toBeNull();
  });

  it("redacts sensitive and custom keys", () => {
    const body = { data: { title: "x", phone: "555", password: "p" }, identifier: "bob" };
    expect(getRequestBody(ctx({ request: { body } }), { ...enabled, redactKeys: ["phone"] })).toEqual({
      data: { title: "x" },
      identifier: "bob",
    });
  });

  it("replaces large bodies with a placeholder", () => {
    const body = { text: "a".repeat(MAX_REQUEST_BODY_LENGTH) };
    expect(getRequestBody(ctx({ request: { body } }), enabled)).toMatch(
      /^\[request body too large: \d+ characters\]$/
    );
  });

  it("keeps string bodies and ignores binary ones", () => {
    expect(getRequestBody(ctx({ request: { body: "plain" } }), enabled)).toBe("plain");
    expect(getRequestBody(ctx({ request: { body: Buffer.from("a") } }), enabled)).toBe(
      "[non-JSON request body]"
    );
  });
});

describe("getApiTokenName", () => {
  it.each(["api-token", "content-api-token"])("returns the name of the api token (%s strategy)", (name) => {
    expect(
      getApiTokenName(ctx({ state: { auth: { strategy: { name }, credentials: { name: "CI" } } } }))
    ).toBe("CI");
  });

  it("returns null when the token has no name", () => {
    expect(
      getApiTokenName(ctx({ state: { auth: { strategy: { name: "api-token" }, credentials: {} } } }))
    ).toBeNull();
  });

  it("returns null for other strategies", () => {
    expect(
      getApiTokenName(
        ctx({ state: { auth: { strategy: { name: "users-permissions" }, credentials: { name: "x" } } } })
      )
    ).toBeNull();
    expect(getApiTokenName(ctx())).toBeNull();
  });
});

describe("getLogData", () => {
  it("applies redactKeys to response bodies", () => {
    const body = { data: { id: 1, phone: "555" } };
    expect(
      getLogData(ctx({ body, state: { route: route("/articles/:id", "article") } }), {
        redactKeys: ["phone"],
      })
    ).toEqual({ data: { id: 1 } });
  });

  it("summarizes find many requests instead of storing the whole payload", () => {
    const data = getLogData(
      ctx({ body: { data: [{ id: 1 }, { id: 2 }] }, request: { query: { populate: "*" } } })
    );
    expect(data).toEqual({ data: "2 record(s) fetched", query: { populate: "*" } });
  });

  it("counts bare array responses (e.g. /users)", () => {
    const data = getLogData(ctx({ body: [{ id: 1 }, { id: 2 }, { id: 3 }] }));
    expect(data).toMatchObject({ data: "3 record(s) fetched" });
  });

  it("handles find many responses without data", () => {
    expect(getLogData(ctx({ body: undefined }))).toMatchObject({ data: "0 record(s) fetched" });
  });

  it("stores the body of single entry requests", () => {
    const body = { data: { id: 1, title: "Hello" }, meta: {} };
    expect(getLogData(ctx({ body, state: { route: route("/articles/:id", "article") } }))).toEqual(body);
  });

  it("removes tokens and passwords from stored bodies", () => {
    const body = { jwt: "secret", refreshToken: "r", password: "p", user: { id: 1, username: "bob" } };
    const data = getLogData(
      ctx({ method: "POST", body, state: { route: route("/auth/local", undefined, "users-permissions") } })
    );
    expect(data).toEqual({ user: { id: 1, username: "bob" } });
  });

  it("stores the error payload for failed requests", () => {
    const body = { data: null, error: { status: 404, name: "NotFoundError", message: "Not Found" } };
    expect(getLogData(ctx({ status: 404, body }))).toEqual(body);
  });

  it("never stores streams or buffers", () => {
    const route1 = { route: route("/files/:id", "file") };
    expect(getLogData(ctx({ body: Readable.from(["a"]), state: route1 }))).toBe("[non-JSON response body]");
    expect(getLogData(ctx({ body: Buffer.from("a"), state: route1 }))).toBe("[non-JSON response body]");
  });

  it("falls back to ctx.response.body", () => {
    const body = { data: { id: 1 } };
    expect(getLogData(ctx({ method: "POST", body: undefined, response: { body } }))).toEqual(body);
  });

  it("stores null for empty bodies", () => {
    expect(getLogData(ctx({ method: "DELETE", status: 204, body: null }))).toBeNull();
  });
});

describe("getUserId", () => {
  const login = route("/auth/local", undefined, "users-permissions");
  const register = route("/auth/local/register", undefined, "users-permissions");

  it("uses the authenticated user", () => {
    expect(getUserId(ctx({ state: { route: route("/articles", "article"), user: { id: 4 } } }))).toBe(4);
  });

  it("takes the user from successful login and register responses", () => {
    const body = { jwt: "x", user: { id: 9 } };
    expect(getUserId(ctx({ method: "POST", status: 200, body, state: { route: login } }))).toBe(9);
    expect(getUserId(ctx({ method: "POST", status: 200, body, state: { route: register } }))).toBe(9);
  });

  it("ignores failed logins and other routes", () => {
    const body = { user: { id: 9 } };
    expect(getUserId(ctx({ method: "POST", status: 400, body, state: { route: login } }))).toBeNull();
    expect(
      getUserId(ctx({ method: "POST", status: 200, body, state: { route: route("/x", "x") } }))
    ).toBeNull();
    expect(getUserId(ctx({ method: "POST", status: 200, body: {}, state: { route: login } }))).toBeNull();
  });
});

describe("buildLogRecord", () => {
  it("builds the full record", () => {
    const record = buildLogRecord(
      ctx({
        method: "POST",
        url: "/api/articles?x=1",
        status: 201,
        body: { data: { id: 3 } },
        state: { route: route("/articles", "article"), user: { id: 7 } },
      })
    );
    expect(record).toEqual({
      method: "POST",
      url: "/api/articles?x=1",
      statusCode: 201,
      user: 7,
      action: "Created a new Article",
      data: { data: { id: 3 } },
      duration: null,
      ip: null,
      userAgent: null,
      apiToken: null,
      requestBody: null,
    });
  });

  it("stores the duration, ip, user agent and api token", () => {
    const record = buildLogRecord(
      ctx({
        request: { query: {}, ip: "203.0.113.7" },
        headers: { "user-agent": "curl/8.0" },
        state: {
          route: route("/articles", "article"),
          auth: { strategy: { name: "api-token" }, credentials: { name: "Frontend" } },
        },
      }),
      { duration: 12.6 }
    );
    expect(record).toMatchObject({
      duration: 13,
      ip: "203.0.113.7",
      userAgent: "curl/8.0",
      apiToken: "Frontend",
    });
  });

  it("does not store the ip when logIpAddress is false", () => {
    const record = buildLogRecord(ctx({ request: { ip: "203.0.113.7" } }), {
      config: { logIpAddress: false },
    });
    expect(record.ip).toBeNull();
  });

  it("truncates long user agents", () => {
    const record = buildLogRecord(ctx({ headers: { "user-agent": "a".repeat(2000) } }));
    expect(record.userAgent).toHaveLength(MAX_USER_AGENT_LENGTH);
  });

  it("stores the request body only when enabled", () => {
    const request = { query: {}, body: { data: { title: "Hi", password: "secret" } } };
    expect(buildLogRecord(ctx({ method: "POST", request })).requestBody).toBeNull();
    expect(
      buildLogRecord(ctx({ method: "POST", request }), { config: { logRequestBody: true } }).requestBody
    ).toEqual({ data: { title: "Hi" } });
  });

  it("uses null when there is no authenticated user", () => {
    expect(buildLogRecord(ctx()).user).toBeNull();
  });
});

describe("isContentApiRequest", () => {
  it.each([
    ["/api", "/api", true],
    ["/api/articles", "/api", true],
    ["/api?x=1", "/api", true],
    ["/apiary", "/api", false],
    ["/api-docs", "/api", false],
    ["/admin/users", "/api", false],
    ["/logz/download", "/api", false],
    ["/v1/articles", "/v1/", true],
    ["", "/api", false],
  ])("%s with prefix %s -> %s", (url, prefix, expected) => {
    expect(isContentApiRequest(url, prefix)).toBe(expected);
  });
});
