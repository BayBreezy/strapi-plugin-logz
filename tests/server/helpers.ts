import { vi } from "vitest";

/**
 * Minimal fake of the parts of the Strapi instance used by the plugin
 */
export const createStrapiMock = (overrides: { config?: Record<string, unknown> } = {}) => {
  const config: Record<string, unknown> = {
    "plugin::logz": { skipList: [], skipEndpoints: [], logIpAddress: true },
    "api.rest.prefix": "/api",
    ...overrides.config,
  };

  const dbQuery = {
    create: vi.fn(async ({ data }) => ({ id: 1, ...data })),
    count: vi.fn(async () => 0),
    findMany: vi.fn(async (_params?: any): Promise<any[]> => []),
    findOne: vi.fn(async (_params?: any): Promise<any> => null),
    findPage: vi.fn(async (_params?: any) => ({
      results: [] as any[],
      pagination: { page: 1, pageSize: 25, pageCount: 0, total: 0 },
    })),
    deleteMany: vi.fn(async (params: any) => ({ count: params?.where?.id?.$in?.length ?? 0 })),
  };
  const documents = {
    findMany: vi.fn(async () => []),
    findOne: vi.fn(async () => null),
    findFirst: vi.fn(async () => null),
    count: vi.fn(async () => 0),
  };
  const services: Record<string, any> = {};

  const strapi = {
    config: { get: vi.fn((key: string, fallback?: unknown) => (key in config ? config[key] : fallback)) },
    db: { query: vi.fn(() => dbQuery) },
    documents: vi.fn(() => documents),
    log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
    requestContext: { get: vi.fn(() => undefined) },
    getModel: vi.fn(() => ({ uid: "plugin::logz.logz", attributes: {} })),
    contentAPI: {
      sanitize: {
        output: vi.fn(async (data) => data),
        query: vi.fn(async (query) => query),
      },
      validate: { query: vi.fn(async () => undefined) },
    },
    plugin: vi.fn(() => ({ service: (name: string) => services[name] })),
  };

  return { strapi, dbQuery, documents, services, config };
};

/** Make the fake available as the `strapi` global, like Strapi does at runtime */
export const setGlobalStrapi = (strapi: unknown) => {
  (globalThis as any).strapi = strapi;
};

/** Minimal Koa-like context */
export const createCtx = (overrides: Record<string, any> = {}) => {
  const headers: Record<string, string> = {};
  return {
    method: "GET",
    url: "/api/articles",
    path: "/api/articles",
    status: 200,
    body: undefined as unknown,
    query: {},
    params: {},
    request: { query: {}, params: {} },
    response: {},
    state: {},
    headers,
    set: vi.fn((key: string, value: string) => {
      headers[key] = value;
    }),
    notFound: vi.fn(function (this: any, message: string) {
      this.status = 404;
      this.body = { error: { status: 404, message } };
    }),
    ...overrides,
  };
};
