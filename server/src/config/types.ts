/**
 * Configuration for the Logz Strapi plugin
 *
 * @example
 * ```ts
 * // config/plugins.ts
 *export default ({ env }) => ({
 *  logz: {
 *    enabled: true,
 *    config: {
 *      skipList: ["car"],
 *      skipEndpoints: ["/auth/local"],
 *      retentionDays: 90,
 *    },
 *  },
 *});
 * ```
 */
export interface LogzConfig {
  /**
   * Enter the list of collections to skip creating logs for
   *
   * @default []
   *
   * @example
   * ```ts
   * // config/plugins.ts
   *export default ({ env }) => ({
   *  // ...
   *  logz: {
   *    enabled: true,
   *    config: {
   *      // This will skip creating logs for the collection "car"
   *      // All requests sent to /api/cars will not be logged
   *      skipList: ["car"],
   *    },
   *  },
   *  // ...
   *});
   */
  skipList: Array<string>;
  /**
   * Enter the list of route paths to skip creating logs for.
   *
   * Use the route path as it is defined in Strapi, without the API prefix
   * (e.g. `/auth/local` or `/articles/:id`).
   *
   * @default []
   *
   * @example
   * ```ts
   * // config/plugins.ts
   *export default ({ env }) => ({
   *  logz: {
   *    enabled: true,
   *    config: {
   *      // Login requests and single article requests will not be logged
   *      skipEndpoints: ["/auth/local", "/articles/:id"],
   *    },
   *  },
   *});
   */
  skipEndpoints: Array<string>;
  /**
   * Automatically delete logs older than this number of days.
   * The cleanup runs shortly after Strapi starts and then every hour.
   *
   * Set to `null` (or leave it out) to keep logs forever.
   *
   * @default null
   */
  retentionDays?: number | null;
  /**
   * Log the requests made to the Logz content API (`/api/logz/...`) itself.
   *
   * @default false
   */
  logOwnRequests?: boolean;
  /**
   * Store the IP address of the client.
   *
   * When Strapi runs behind a reverse proxy, enable Strapi's `proxy` server option
   * so the IP of the client is stored instead of the IP of the proxy.
   *
   * @default true
   */
  logIpAddress?: boolean;
  /**
   * Store the body of the request (e.g. the data sent to create an entry).
   * Sensitive keys (passwords, tokens, ...) and the keys in `redactKeys` are removed.
   * Bodies larger than 10,000 characters are replaced with a placeholder.
   *
   * @default false
   */
  logRequestBody?: boolean;
  /**
   * Extra keys removed from the stored request and response bodies, at any depth.
   * Matching is case insensitive. Passwords and tokens are always removed.
   *
   * @default []
   *
   * @example
   * ```ts
   * redactKeys: ["phoneNumber", "creditCard"]
   * ```
   */
  redactKeys?: Array<string>;
}
