// Cloudflare Workers reference configuration for LeilõesBR Radar
export default {
  name: "leiloesbr-tracker",
  main: "src/index.js",
  compatibility_date: "2026-12-01",
  compatibility_flags: ["nodejs_compat"],
  observability: {
    enabled: true,
    head_sampling_rate: 1,
    logs: {
      enabled: true,
      head_sampling_rate: 1,
      invocation_logs: true,
    },
    traces: {
      enabled: true,
      head_sampling_rate: 0.1,
    },
  },
  triggers: {
    crons: ["*/15 * * * *"],
  },
  vars: {
    // Configure your real allowlisted emails and database ID in Cloudflare Workers settings
    // or a gitignored local wrangler config — never commit personal emails or IDs.
    ALLOWED_EMAILS: "you@example.com",
    REQUIRE_ACCESS: "true",
  },
  d1_databases: [
    {
      binding: "DB",
      database_name: "leiloesbr-tracker-db",
      database_id: "<YOUR_D1_DATABASE_ID>",
    },
  ],
};
