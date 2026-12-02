/**
 * Cloudflare Worker entrypoint for LeilõesBR Radar.
 * Handles HTTP UI/API requests and scheduled Cron Triggers.
 */

import {
  checkDailyQuota,
  createGroup,
  createSearch,
  deleteSearch,
  getQuotaLimitsSnapshot,
  getSearchById,
  getSettings,
  getSummaryCounts,
  getUsageSnapshot,
  listGroupsWithCounts,
  listItems,
  listSearchesWithCounts,
  listSyncLogs,
  markAllSeen,
  markGroupSeen,
  markSearchSeen,
  recordDailyQuota,
  renameGroup,
  runScheduledSync,
  setItemSeenState,
  syncSearch,
  updateItemFavorite,
  updateItemHidden,
  updateSearch,
  updateSettings,
} from "./db.js";
import { renderAppHtml, renderFaviconSvg, renderManifestJson } from "./ui.js";

const REFRESH_COOLDOWN_MS = 15 * 1000;
const MAX_JSON_BODY_BYTES = 16 * 1024;
const READ_BURST_LIMIT = 60;
const WRITE_BURST_LIMIT = 30;
const REFRESH_BURST_LIMIT = 15;
const PAGE_BURST_LIMIT = 45;
const BURST_WINDOW_MS = 60 * 1000;
const _rateBuckets = new Map();

function checkBurstLimit(bucketKey, limit) {
  const now = Date.now();
  const cutoff = now - BURST_WINDOW_MS;
  const arr = (_rateBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
  if (arr.length >= limit) {
    const oldest = arr[0] || now;
    const retryAfter = Math.max(1, Math.ceil((oldest + BURST_WINDOW_MS - now) / 1000));
    _rateBuckets.set(bucketKey, arr);
    return { ok: false, retryAfter };
  }
  arr.push(now);
  _rateBuckets.set(bucketKey, arr);
  return { ok: true, retryAfter: 0 };
}

async function guardEndpoint(env, { bucket, burstLimit, quotaKind = null, estimatedWrites = 0, estimatedReads = 0 }) {
  const burst = checkBurstLimit(bucket, burstLimit);
  if (!burst.ok) {
    return json(
      { error: `Rate limit active — retry in ${burst.retryAfter}s`, retry_after_seconds: burst.retryAfter },
      429,
      { "Retry-After": String(burst.retryAfter) }
    );
  }
  if (quotaKind && env.DISABLE_QUOTA !== "true") {
    const q = await checkDailyQuota(env.DB, { kind: quotaKind, estimatedWrites, estimatedReads });
    if (!q.ok) {
      return json(
        { error: q.error, retry_after_seconds: q.retryAfter, quota: q.quota, limits: getQuotaLimitsSnapshot() },
        429,
        { "Retry-After": String(q.retryAfter) }
      );
    }
  }
  return null;
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

/**
 * Hash a passcode using SHA-256 hex digest.
 * @param {string} value
 * @returns {Promise<string>}
 */
async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time string comparison using fixed-length SHA-256 digests.
 * @param {string} a
 * @param {string} b
 * @returns {Promise<boolean>}
 */
async function timingSafeEqualStr(a, b) {
  const bufA = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(a))
  );
  const bufB = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(b))
  );
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

/**
 * Verify Cloudflare Zero Trust Access identity against ALLOWED_EMAILS / ALLOWED_EMAIL.
 * @param {Request} request
 * @param {object} env
 * @param {object} ctx
 * @returns {Promise<Response | null>}
 */
async function checkAccessAuth(request, env, ctx) {
  if (env.REQUIRE_ACCESS !== "true") {
    return null;
  }
  const rawAllowed = String(env.ALLOWED_EMAILS || env.ALLOWED_EMAIL || "");
  const allowedList = rawAllowed
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (allowedList.length === 0) {
    return json({ error: "Access policy misconfigured" }, 403);
  }

  let cfEmail = "";
  if (ctx?.access) {
    try {
      const identity = await ctx.access.getIdentity();
      if (identity?.email) cfEmail = String(identity.email).trim().toLowerCase();
    } catch {
      cfEmail = "";
    }
  }
  if (!cfEmail) {
    cfEmail = String(request.headers.get("Cf-Access-Authenticated-User-Email") || "")
      .trim()
      .toLowerCase();
  }
  if (!cfEmail) {
    return json({ error: "Cloudflare Access required" }, 403);
  }

  let matched = false;
  for (const allowedEmail of allowedList) {
    if (await timingSafeEqualStr(cfEmail, allowedEmail)) {
      matched = true;
    }
  }
  if (!matched) {
    return json({ error: "Access denied" }, 403);
  }
  return null;
}

/**
 * Check optional in-app passcode lock.
 * @param {Request} request
 * @param {Record<string, string>} settings
 * @returns {Promise<Response | null>}
 */
async function checkPasscodeAuth(request, settings) {
  const storedHash = settings.passcode_hash || "";
  if (storedHash) {
    const provided = request.headers.get("X-App-Passcode") || "";
    if (!provided) {
      return json({ error: "Passcode required" }, 401);
    }
    const providedHash = await sha256Hex(provided);
    if (!(await timingSafeEqualStr(providedHash, storedHash))) {
      return json({ error: "Invalid passcode" }, 401);
    }
  }
  return null;
}

async function readJsonBody(request) {
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > MAX_JSON_BODY_BYTES) {
    return { __tooLarge: true };
  }
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_JSON_BODY_BYTES) {
      return { __tooLarge: true };
    }
    if (!raw.trim()) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    try {
      if (method === "GET" && path === "/api/health") {
        const blocked = await guardEndpoint(env, { bucket: "health", burstLimit: PAGE_BURST_LIMIT });
        if (blocked) return blocked;
        const check = await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ ok: Boolean(check?.ok), service: "leiloesbr-tracker" });
      }

      // Enforce Cloudflare Zero Trust Access on all app UI and API routes when enabled
      const accessErr = await checkAccessAuth(request, env, ctx);
      if (accessErr) return accessErr;

      // Static UI routes
      if (method === "GET" && (path === "/" || path === "/index.html")) {
        const blocked = await guardEndpoint(env, { bucket: "page", burstLimit: PAGE_BURST_LIMIT });
        if (blocked) return blocked;
        return new Response(renderAppHtml(), {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-cache",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "same-origin",
          },
        });
      }
      if (method === "GET" && path === "/favicon.svg") {
        return new Response(renderFaviconSvg(), {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }
      if (method === "GET" && path === "/manifest.webmanifest") {
        return new Response(renderManifestJson(), {
          headers: {
            "Content-Type": "application/manifest+json; charset=utf-8",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }

      // All /api/* routes enforce optional passcode + rate/quota guardrails
      if (path.startsWith("/api/")) {
        const settings = await getSettings(env.DB);
        const passErr = await checkPasscodeAuth(request, settings);
        if (passErr) return passErr;

        // GET /api/usage
        if (method === "GET" && path === "/api/usage") {
          const blocked = await guardEndpoint(env, { bucket: "read", burstLimit: READ_BURST_LIMIT });
          if (blocked) return blocked;
          return json(await getUsageSnapshot(env.DB));
        }

        // GET /api/bootstrap
        if (method === "GET" && path === "/api/bootstrap") {
          const blocked = await guardEndpoint(env, {
            bucket: "read",
            burstLimit: READ_BURST_LIMIT,
            quotaKind: "read",
            estimatedWrites: 1,
            estimatedReads: 500,
          });
          if (blocked) return blocked;
          const [searches, groups, summary, usageSnap] = await Promise.all([
            listSearchesWithCounts(env.DB),
            listGroupsWithCounts(env.DB, settings.custom_groups_json),
            getSummaryCounts(env.DB),
            getUsageSnapshot(env.DB),
          ]);
          await recordDailyQuota(env.DB, { apiRequests: 1, rowsRead: 25, rowsWritten: 0 });
          const { passcode_hash, ...safeSettings } = settings;
          return json({
            searches,
            groups,
            summary,
            settings: {
              ...safeSettings,
              passcode_enabled: Boolean(passcode_hash),
            },
            quota: usageSnap,
          });
        }

        // GET /api/items
        if (method === "GET" && path === "/api/items") {
          const blocked = await guardEndpoint(env, {
            bucket: "read",
            burstLimit: READ_BURST_LIMIT,
            quotaKind: "read",
            estimatedWrites: 1,
            estimatedReads: 1200,
          });
          if (blocked) return blocked;
          const items = await listItems(env.DB, {
            view: url.searchParams.get("view") || "new",
            searchId: url.searchParams.get("search_id"),
            group: url.searchParams.get("group") || "",
            tab: url.searchParams.get("tab") || "all",
            uf: url.searchParams.get("uf") || "*",
            q: url.searchParams.get("q") || "",
            maxPrice: url.searchParams.get("max_price") || "",
            sort: url.searchParams.get("sort") || "newest",
            limit: url.searchParams.get("limit") || 200,
          });
          await recordDailyQuota(env.DB, { apiRequests: 1, rowsRead: Math.max(10, items.length * 2), rowsWritten: 0 });
          return json({ items });
        }

        // POST /api/items/mark-all-seen
        if (method === "POST" && path === "/api/items/mark-all-seen") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 50,
            estimatedReads: 200,
          });
          if (blocked) return blocked;
          await markAllSeen(env.DB);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 5, rowsRead: 10 });
          return json({ ok: true });
        }

        // POST /api/groups (create an empty group for drag-and-drop)
        if (method === "POST" && path === "/api/groups") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 5,
            estimatedReads: 10,
          });
          if (blocked) return blocked;
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body || !String(body.name || "").trim()) {
            return json({ error: "Group name is required" }, 400);
          }
          let created;
          try {
            created = await createGroup(env.DB, body.name);
          } catch (err) {
            if (err && err.status) return json({ error: err.message }, err.status);
            throw err;
          }
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 1, rowsRead: 2 });
          return json({ ok: true, group: created }, 201);
        }

        // POST /api/groups/mark-seen
        if (method === "POST" && path === "/api/groups/mark-seen") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 50,
            estimatedReads: 200,
          });
          if (blocked) return blocked;
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body || !String(body.group || "").trim()) {
            return json({ error: "Group name is required" }, 400);
          }
          await markGroupSeen(env.DB, body.group);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 5, rowsRead: 10 });
          return json({ ok: true });
        }

        // PATCH /api/groups
        if (method === "PATCH" && path === "/api/groups") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 25,
            estimatedReads: 50,
          });
          if (blocked) return blocked;
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body || !String(body.old_name || "").trim()) {
            return json({ error: "old_name is required" }, 400);
          }
          await renameGroup(env.DB, body.old_name, body.new_name ?? "");
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 5, rowsRead: 10 });
          return json({ ok: true });
        }

        // POST /api/searches (create & immediately run initial baseline sync)
        if (method === "POST" && path === "/api/searches") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 200,
            estimatedReads: 1500,
          });
          if (blocked) return blocked;
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body || !String(body.keyword || "").trim()) {
            return json({ error: "Keyword is required" }, 400);
          }
          let created;
          try {
            created = await createSearch(env.DB, body);
          } catch (err) {
            if (err && err.status === 429) {
              return json({ error: err.message }, 429);
            }
            throw err;
          }
          const sync = await syncSearch(env, created, "initial", {
            itemsPerFetch: Number(settings.items_per_fetch || 84),
          });
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 1, rowsRead: 5 });
          const updatedSearch = await getSearchById(env.DB, created.id);
          return json({ search: updatedSearch, sync }, 201);
        }

        // /api/searches/:id
        const searchIdMatch = path.match(/^\/api\/searches\/(\d+)$/);
        if (searchIdMatch) {
          const id = Number(searchIdMatch[1]);
          if (method === "PATCH") {
            const blocked = await guardEndpoint(env, {
              bucket: "write",
              burstLimit: WRITE_BURST_LIMIT,
              quotaKind: "write",
              estimatedWrites: 100,
              estimatedReads: 400,
            });
            if (blocked) return blocked;
            const body = await readJsonBody(request);
            if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
            if (!body) return json({ error: "Invalid JSON body" }, 400);
            const result = await updateSearch(env.DB, id, body);
            if (!result) return json({ error: "Search not found" }, 404);
            await recordDailyQuota(env.DB, {
              apiRequests: 1,
              writeOps: 1,
              rowsWritten: result.rowsWritten,
              rowsRead: result.rowsRead,
            });
            return json({ search: result.search, pruned_count: result.pruned_count });
          }
          if (method === "DELETE") {
            const blocked = await guardEndpoint(env, {
              bucket: "write",
              burstLimit: WRITE_BURST_LIMIT,
              quotaKind: "write",
              estimatedWrites: 100,
              estimatedReads: 400,
            });
            if (blocked) return blocked;
            await deleteSearch(env.DB, id);
            await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 10, rowsRead: 20 });
            return json({ ok: true });
          }
        }

        // POST /api/searches/:id/refresh
        const refreshMatch = path.match(/^\/api\/searches\/(\d+)\/refresh$/);
        if (method === "POST" && refreshMatch) {
          const itemsPerFetch = Number(settings.items_per_fetch || 84);
          const blocked = await guardEndpoint(env, {
            bucket: "refresh",
            burstLimit: REFRESH_BURST_LIMIT,
            quotaKind: "scrape",
            estimatedWrites: Math.max(40, itemsPerFetch * 2 + 20),
            estimatedReads: 1500,
          });
          if (blocked) return blocked;

          const id = Number(refreshMatch[1]);
          const search = await getSearchById(env.DB, id);
          if (!search) return json({ error: "Search not found" }, 404);

          // ?force=1 skips only the 30s per-search cooldown (never burst or daily limits)
          const force = url.searchParams.get("force") === "1";
          if (!force && search.last_synced_at) {
            const elapsedMs = Date.now() - new Date(search.last_synced_at).getTime();
            if (elapsedMs < REFRESH_COOLDOWN_MS) {
              const retrySec = Math.ceil((REFRESH_COOLDOWN_MS - elapsedMs) / 1000);
              return json(
                { error: `Please wait ${retrySec}s before refreshing again`, retry_after_seconds: retrySec },
                429,
                { "Retry-After": String(retrySec) }
              );
            }
          }

          const result = await syncSearch(env, search, "manual", { itemsPerFetch });
          await recordDailyQuota(env.DB, { apiRequests: 1, rowsWritten: 0, rowsRead: 2 });
          if (result.quota_exceeded) {
            return json(
              { error: result.error, retry_after_seconds: result.retry_after_seconds },
              429,
              { "Retry-After": String(result.retry_after_seconds || 3600) }
            );
          }
          if (!result.ok) {
            return json({ error: result.error || "Sync failed" }, 502);
          }
          return json(result);
        }

        // POST /api/searches/:id/mark-seen
        const markSeenMatch = path.match(/^\/api\/searches\/(\d+)\/mark-seen$/);
        if (method === "POST" && markSeenMatch) {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 50,
            estimatedReads: 100,
          });
          if (blocked) return blocked;
          const id = Number(markSeenMatch[1]);
          await markSearchSeen(env.DB, id);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 5, rowsRead: 5 });
          return json({ ok: true });
        }

        // PATCH /api/items/:pieceId/favorite
        const favMatch = path.match(/^\/api\/items\/([^/]+)\/favorite$/);
        if (method === "PATCH" && favMatch) {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 5,
            estimatedReads: 20,
          });
          if (blocked) return blocked;
          const pieceId = decodeURIComponent(favMatch[1]);
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body) return json({ error: "Invalid JSON body" }, 400);
          const item = await updateItemFavorite(env.DB, pieceId, body);
          if (!item) return json({ error: "Item not found" }, 404);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 1, rowsRead: 2 });
          return json({ item });
        }

        // PATCH /api/items/:pieceId/hidden
        const hideMatch = path.match(/^\/api\/items\/([^/]+)\/hidden$/);
        if (method === "PATCH" && hideMatch) {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 5,
            estimatedReads: 20,
          });
          if (blocked) return blocked;
          const pieceId = decodeURIComponent(hideMatch[1]);
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body || body.is_hidden === undefined) {
            return json({ error: "is_hidden is required" }, 400);
          }
          const item = await updateItemHidden(env.DB, pieceId, Boolean(body.is_hidden));
          if (!item) return json({ error: "Item not found" }, 404);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 2, rowsRead: 2 });
          return json({ item });
        }

        // POST /api/items/:pieceId/seen
        const itemSeenMatch = path.match(/^\/api\/items\/([^/]+)\/seen$/);
        if (method === "POST" && itemSeenMatch) {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 10,
            estimatedReads: 20,
          });
          if (blocked) return blocked;
          const pieceId = decodeURIComponent(itemSeenMatch[1]);
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          await setItemSeenState(
            env.DB,
            pieceId,
            Boolean(body?.is_new),
            body?.search_id ? Number(body.search_id) : null
          );
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: 2, rowsRead: 2 });
          return json({ ok: true });
        }

        // PATCH /api/settings
        if (method === "PATCH" && path === "/api/settings") {
          const blocked = await guardEndpoint(env, {
            bucket: "write",
            burstLimit: WRITE_BURST_LIMIT,
            quotaKind: "write",
            estimatedWrites: 10,
            estimatedReads: 20,
          });
          if (blocked) return blocked;
          const body = await readJsonBody(request);
          if (body?.__tooLarge) return json({ error: "Payload too large" }, 413);
          if (!body) return json({ error: "Invalid JSON body" }, 400);
          const updates = {};
          if (body.auto_sync_enabled !== undefined) {
            updates.auto_sync_enabled = body.auto_sync_enabled ? "true" : "false";
          }
          if (body.refresh_interval_hours !== undefined) {
            const hrs = Number(body.refresh_interval_hours);
            if ([0, 1, 2, 4, 6, 12, 24].includes(hrs)) {
              updates.refresh_interval_hours = String(hrs);
            }
          }
          if (body.items_per_fetch !== undefined) {
            const cnt = Number(body.items_per_fetch);
            if ([42, 84, 126].includes(cnt)) {
              updates.items_per_fetch = String(cnt);
            }
          }
          if (body.clear_passcode) {
            updates.passcode_hash = "";
          } else if (body.new_passcode) {
            updates.passcode_hash = await sha256Hex(String(body.new_passcode));
          }
          await updateSettings(env.DB, updates);
          await recordDailyQuota(env.DB, { apiRequests: 1, writeOps: 1, rowsWritten: Object.keys(updates).length, rowsRead: 5 });
          return json({ ok: true });
        }

        // GET /api/sync-logs
        if (method === "GET" && path === "/api/sync-logs") {
          const blocked = await guardEndpoint(env, {
            bucket: "read",
            burstLimit: READ_BURST_LIMIT,
            quotaKind: "read",
            estimatedWrites: 1,
            estimatedReads: 100,
          });
          if (blocked) return blocked;
          const logs = await listSyncLogs(env.DB, 40);
          await recordDailyQuota(env.DB, { apiRequests: 1, rowsRead: logs.length, rowsWritten: 0 });
          return json({ logs });
        }

        return json({ error: "Not found" }, 404);
      }

      return new Response("Not found", { status: 404 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(JSON.stringify({ event: "fetch_error", path, method, error: msg }));
      return json({ error: msg }, 500);
    }
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      runScheduledSync(env).catch((err) => {
        console.error(
          JSON.stringify({
            event: "cron_error",
            cron: controller.cron,
            error: err instanceof Error ? err.message : String(err),
          })
        );
      })
    );
  },
};
