import config from "../config";

/**
 * Admin routes are only available to authenticated admin users with the
 * "Allow Logz dashboard access" permission.
 */
export const adminPolicies = [
  "admin::isAuthenticatedAdmin",
  {
    name: "admin::hasPermissions",
    config: { actions: [`plugin::${config.pluginName}.menu-link`] },
  },
];

export default {
  // The admin only routes
  admin: {
    type: "admin",
    routes: [
      {
        method: "GET",
        path: "/download",
        handler: "logz.adminDownload",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/dashboard-totals",
        handler: "logz.dashboardTotals",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/requests-over-time",
        handler: "logz.requestOverTime",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/login-vs-register",
        handler: "logz.loginVsRegister",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/most-accessed",
        handler: "logz.mostAccessed",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/logs",
        handler: "logz.adminFindLogs",
        config: { policies: adminPolicies },
      },
      {
        method: "GET",
        path: "/logs/:id",
        handler: "logz.adminFindLog",
        config: { policies: adminPolicies },
      },
    ],
  },
  // The content api routes (permissions are managed in Users & Permissions)
  "content-api": {
    type: "content-api",
    routes: [
      {
        method: "GET",
        path: "/download",
        handler: "logz.download",
      },
      {
        method: "GET",
        path: "/",
        handler: "logz.find",
      },
      {
        method: "GET",
        path: "/dashboard-totals",
        handler: "logz.dashboardTotals",
      },
      {
        method: "GET",
        path: "/requests-over-time",
        handler: "logz.requestOverTime",
      },
      {
        method: "GET",
        path: "/login-vs-register",
        handler: "logz.loginVsRegister",
      },
      {
        method: "GET",
        path: "/most-accessed",
        handler: "logz.mostAccessed",
      },
      {
        method: "GET",
        path: "/:id",
        handler: "logz.findOne",
      },
    ],
  },
};
