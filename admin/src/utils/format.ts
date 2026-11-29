/**
 * Format a request duration (in milliseconds)
 */
export const formatDuration = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "–";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
};

/**
 * Colors of the badge used for a status code
 */
export const getStatusColors = (status: number | null | undefined) => {
  if (!status) return { backgroundColor: "neutral150", textColor: "neutral700" } as const;
  if (status >= 500) return { backgroundColor: "danger100", textColor: "danger700" } as const;
  if (status >= 400) return { backgroundColor: "warning100", textColor: "warning700" } as const;
  if (status >= 300) return { backgroundColor: "secondary100", textColor: "secondary700" } as const;
  return { backgroundColor: "success100", textColor: "success700" } as const;
};

/**
 * Pretty print a stored JSON value
 */
export const formatJson = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

/**
 * Describe who made the request: the user, the API token or nobody
 */
export const getRequester = (log: {
  user?: { email?: string | null; username?: string | null } | null;
  apiToken?: string | null;
}): { type: "user" | "token" | "anonymous"; label: string } => {
  if (log.user) return { type: "user", label: log.user.email || log.user.username || "User" };
  if (log.apiToken) return { type: "token", label: log.apiToken };
  return { type: "anonymous", label: "" };
};
