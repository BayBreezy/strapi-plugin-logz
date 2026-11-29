import config from "../config";
import { isContentApiRequest } from "../utils/log";

/**
 * Middleware used to log content API requests.
 *
 * The log is written in the background so it never delays (or breaks) the response.
 */
const middleware = async (ctx, next) => {
  const startedAt = performance.now();
  await next();

  const apiPrefix = strapi.config.get<string>("api.rest.prefix", "/api");
  if (!isContentApiRequest(ctx.path ?? ctx.request?.url, apiPrefix)) return;

  const duration = performance.now() - startedAt;
  Promise.resolve()
    .then(() => strapi.plugin(config.pluginName).service(config.pluginName).create(ctx, { duration }))
    .catch((error) => strapi.log.error(error));
};

export default middleware;
