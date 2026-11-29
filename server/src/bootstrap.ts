import type { Core } from "@strapi/strapi";
import config from "./config";
import { startRetentionSchedule } from "./utils/retention";

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  // Register permission actions.
  const actions = [
    {
      section: "plugins",
      displayName: "Allow Logz dashboard access",
      uid: "menu-link",
      pluginName: config.pluginName,
    },
  ];
  await strapi.admin.services.permission.actionProvider.registerMany(actions);

  // Delete old logs when `retentionDays` is configured
  startRetentionSchedule(strapi, config.pluginName);
};

export default bootstrap;
