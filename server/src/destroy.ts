import type { Core } from "@strapi/strapi";
import { stopRetentionSchedule } from "./utils/retention";

const destroy = (_: { strapi: Core.Strapi }) => {
  stopRetentionSchedule();
};

export default destroy;
