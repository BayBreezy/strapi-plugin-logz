import type { LogzConfig } from "./types";

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((v) => typeof v === "string");

const assertBoolean = (config: Record<string, unknown>, key: keyof LogzConfig) => {
  if (config[key] !== undefined && typeof config[key] !== "boolean") {
    throw new Error(`[logz] ${key} must be a boolean`);
  }
};

export default {
  default: (): Required<LogzConfig> => ({
    // The default configuration for the plugin
    skipList: [],
    skipEndpoints: [],
    retentionDays: null,
    logOwnRequests: false,
    logIpAddress: true,
    logRequestBody: false,
    redactKeys: [],
  }),
  validator(config: Partial<LogzConfig>) {
    if (config.skipList !== undefined && !isStringArray(config.skipList)) {
      throw new Error("[logz] skipList must be an array of strings");
    }
    if (config.skipEndpoints !== undefined && !isStringArray(config.skipEndpoints)) {
      throw new Error("[logz] skipEndpoints must be an array of strings");
    }
    if (config.redactKeys !== undefined && !isStringArray(config.redactKeys)) {
      throw new Error("[logz] redactKeys must be an array of strings");
    }
    const { retentionDays } = config;
    if (
      retentionDays !== undefined &&
      retentionDays !== null &&
      !(typeof retentionDays === "number" && Number.isFinite(retentionDays) && retentionDays > 0)
    ) {
      throw new Error("[logz] retentionDays must be a positive number or null");
    }
    assertBoolean(config, "logOwnRequests");
    assertBoolean(config, "logIpAddress");
    assertBoolean(config, "logRequestBody");
  },
  /** The name of the plugin @default "logz" */
  pluginName: "logz",
};
