/**
 * D1 persistence, minimal-write delta sync, and query helpers for LeilõesBR Radar.
 */

import { itemMatchesSearchFilters, scrapeSearch } from "./scraper.js";

const QUERY_CHUNK_SIZE = 75;
const BATCH_CHUNK_SIZE = 50;
const ENDED_GRACE_MS = 2 * 60 * 60 * 1000;

export const MAX_DAILY_API_REQUESTS = 6000;
export const MAX_DAILY_WRITE_OPS = 800;
export const MAX_DAILY_SCRAPES = 180;
export const MAX_DAILY_D1_WRITES = 55000;
export const MAX_DAILY_D1_READS = 2500000;
export const MAX_SAVED_SEARCHES = 50;
export const MAX_GROUPS = 40;
export const MAX_STORED_ITEMS = 6000;
export const MAX_SYNC_LOGS_HISTORY = 200;
export const MAX_QUOTA_HISTORY_DAYS = 35;

export function utcDayKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function secondsUntilUtcMidnight(nowMs = Date.now()) {
  const nextUtcMidnight = new Date(nowMs);
  nextUtcMidnight.setUTCHours(24, 0, 0, 0);
  return Math.max(60, Math.ceil((nextUtcMidnight.getTime() - nowMs) / 1000));
}

export function extractD1Meta(resultOrBatch) {
  let rowsRead = 0;
  let rowsWritten = 0;
  const list = Array.isArray(resultOrBatch) ? resultOrBatch : [resultOrBatch];
  for (const entry of list) {
    const meta = entry && typeof entry === "object" ? entry.meta : null;
    if (meta && typeof meta === "object") {
      const rr = Number(meta.rows_read ?? 0);
      const rw = Number(meta.rows_written ?? 0);
      if (Number.isFinite(rr) && rr > 0) rowsRead += rr;
      if (Number.isFinite(rw) && rw > 0) rowsWritten += rw;
    }
  }
  return { rowsRead, rowsWritten };
}

export function getQuotaLimitsSnapshot() {
  return {
    max_daily_api_requests: MAX_DAILY_API_REQUESTS,
    max_daily_write_ops: MAX_DAILY_WRITE_OPS,
    max_daily_scrapes: MAX_DAILY_SCRAPES,
    max_daily_d1_writes: MAX_DAILY_D1_WRITES,
    max_daily_d1_reads: MAX_DAILY_D1_READS,
    max_saved_searches: MAX_SAVED_SEARCHES,
    max_stored_items: MAX_STORED_ITEMS,
    max_sync_logs_history: MAX_SYNC_LOGS_HISTORY,
  };
}

export async function getTodayQuota(db, day = utcDayKey()) {
  const row = await db
    .prepare(
      `SELECT utc_day, api_requests, scrape_runs, write_ops, rows_written, rows_read, updated_at
       FROM daily_quota WHERE utc_day = ?1`
    )
    .bind(day)
    .first();
  return {
    utc_day: row?.utc_day || day,
    api_requests: Number(row?.api_requests ?? 0),
    scrape_runs: Number(row?.scrape_runs ?? 0),
    write_ops: Number(row?.write_ops ?? 0),
    rows_written: Number(row?.rows_written ?? 0),
    rows_read: Number(row?.rows_read ?? 0),
    updated_at: row?.updated_at ?? null,
  };
}

export async function checkDailyQuota(db, { kind = "read", estimatedWrites = 0, estimatedReads = 0 } = {}) {
  const nowMs = Date.now();
  const day = utcDayKey(nowMs);
  const quota = await getTodayQuota(db, day);
  const retryAfter = secondsUntilUtcMidnight(nowMs);

  if (quota.api_requests >= MAX_DAILY_API_REQUESTS) {
    return { ok: false, error: "Daily API request limit reached", retryAfter, quota };
  }
  if (quota.rows_read >= MAX_DAILY_D1_READS || quota.rows_read + estimatedReads > MAX_DAILY_D1_READS) {
    return { ok: false, error: "Daily D1 row read budget reached", retryAfter, quota };
  }
  if (quota.rows_written >= MAX_DAILY_D1_WRITES || quota.rows_written + estimatedWrites > MAX_DAILY_D1_WRITES) {
    return { ok: false, error: "Daily D1 row write budget reached", retryAfter, quota };
  }
  if (kind === "write" && quota.write_ops >= MAX_DAILY_WRITE_OPS) {
    return { ok: false, error: "Daily write operation limit reached", retryAfter, quota };
  }
  if (kind === "scrape" && quota.scrape_runs >= MAX_DAILY_SCRAPES) {
    return { ok: false, error: "Daily free-tier safety scrape limit reached", retryAfter, quota };
  }
  return { ok: true, retryAfter: 0, quota };
}

export async function recordDailyQuota(
  db,
  { apiRequests = 1, scrapeRuns = 0, writeOps = 0, rowsWritten = 0, rowsRead = 0 } = {}
) {
  const now = nowIso();
  const day = now.slice(0, 10);
  const addApi = Math.max(0, Math.trunc(Number(apiRequests || 0)));
  const addScrape = Math.max(0, Math.trunc(Number(scrapeRuns || 0)));
  const addWriteOps = Math.max(0, Math.trunc(Number(writeOps || 0)));
  const addRowsWritten = Math.max(0, Math.trunc(Number(rowsWritten || 0))) + 1;
  const addRowsRead = Math.max(0, Math.trunc(Number(rowsRead || 0)));
  await db
    .prepare(
      `INSERT INTO daily_quota (
         utc_day, api_requests, scrape_runs, write_ops, rows_written, rows_read, updated_at
       ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
       ON CONFLICT(utc_day) DO UPDATE SET
         api_requests = daily_quota.api_requests + excluded.api_requests,
         scrape_runs = daily_quota.scrape_runs + excluded.scrape_runs,
         write_ops = daily_quota.write_ops + excluded.write_ops,
         rows_written = daily_quota.rows_written + excluded.rows_written,
         rows_read = daily_quota.rows_read + excluded.rows_read,
         updated_at = excluded.updated_at`
    )
    .bind(day, addApi, addScrape, addWriteOps, addRowsWritten, addRowsRead, now)
    .run();
}

export async function getUsageSnapshot(db) {
  const day = utcDayKey();
  const batchRes = await db.batch([
    db
      .prepare(
        `SELECT utc_day, api_requests, scrape_runs, write_ops, rows_written, rows_read, updated_at
         FROM daily_quota WHERE utc_day = ?1`
      )
      .bind(day),
    db.prepare(
      `SELECT
         (SELECT COUNT(*) FROM saved_searches) AS searches_cnt,
         (SELECT COUNT(*) FROM items) AS items_cnt,
         (SELECT COUNT(*) FROM sync_logs) AS logs_cnt`
    ),
  ]);
  const qRow = batchRes?.[0]?.results?.[0];
  const cntRow = batchRes?.[1]?.results?.[0];
  return {
    ok: true,
    utc_day: day,
    usage: {
      utc_day: qRow?.utc_day || day,
      api_requests: Number(qRow?.api_requests ?? 0),
      scrape_runs: Number(qRow?.scrape_runs ?? 0),
      write_ops: Number(qRow?.write_ops ?? 0),
      rows_written: Number(qRow?.rows_written ?? 0),
      rows_read: Number(qRow?.rows_read ?? 0),
      updated_at: qRow?.updated_at ?? null,
    },
    limits: getQuotaLimitsSnapshot(),
    db_rows: {
      searches: Number(cntRow?.searches_cnt ?? 0),
      items: Number(cntRow?.items_cnt ?? 0),
      sync_logs: Number(cntRow?.logs_cnt ?? 0),
    },
    free_tier_budget: {
      d1_writes_account_limit: 100000,
      d1_reads_account_limit: 5000000,
      worker_requests_account_limit: 100000,
      leiloesbr_tracker_allocation: {
        d1_writes: MAX_DAILY_D1_WRITES,
        d1_reads: MAX_DAILY_D1_READS,
        api_requests: MAX_DAILY_API_REQUESTS,
      },
    },
  };
}

function nowIso() {
  return new Date().toISOString();
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

/**
 * Execute an array of D1 prepared statements in safe chunked batches.
 * @param {D1Database} db
 * @param {D1PreparedStatement[]} statements
 * @returns {Promise<{ rowsRead: number, rowsWritten: number }>}
 */
async function runBatched(db, statements) {
  let rowsRead = 0;
  let rowsWritten = 0;
  for (const chunk of chunkArray(statements, BATCH_CHUNK_SIZE)) {
    if (chunk.length > 0) {
      const bRes = await db.batch(chunk);
      const m = extractD1Meta(bRes);
      rowsRead += m.rowsRead;
      rowsWritten += m.rowsWritten;
    }
  }
  return { rowsRead, rowsWritten };
}

/**
 * Read application settings as a clean object.
 * @param {D1Database} db
 * @returns {Promise<Record<string, string>>}
 */
export async function getSettings(db) {
  const { results } = await db
    .prepare("SELECT key, value FROM settings")
    .all();
  const map = {
    refresh_interval_hours: "4",
    auto_sync_enabled: "true",
    items_per_fetch: "84",
    passcode_hash: "",
    custom_groups_json: "[]",
    last_cron_at: "",
    last_cron_summary: "",
  };
  for (const row of results || []) {
    map[row.key] = row.value;
  }
  return map;
}

/**
 * Persist allowed settings keys.
 * @param {D1Database} db
 * @param {Record<string, string>} updates
 */
export async function updateSettings(db, updates) {
  const ts = nowIso();
  const stmts = [];
  for (const [key, value] of Object.entries(updates)) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
        .bind(key, String(value ?? ""), ts)
    );
  }
  await runBatched(db, stmts);
}

/**
 * List all saved searches with live new/active/ended counts.
 * @param {D1Database} db
 * @returns {Promise<Array<object>>}
 */
export async function listSearchesWithCounts(db) {
  const { results } = await db
    .prepare(
      `SELECT
         s.*,
         COALESCE(SUM(CASE WHEN i.is_hidden = 0 AND si.is_new = 1 AND si.is_active = 1 THEN 1 ELSE 0 END), 0) AS new_count,
         COALESCE(SUM(CASE WHEN i.is_hidden = 0 AND si.is_active = 1 THEN 1 ELSE 0 END), 0) AS active_count,
         COALESCE(SUM(CASE WHEN i.is_hidden = 0 AND si.is_active = 0 THEN 1 ELSE 0 END), 0) AS ended_count,
         COALESCE(SUM(CASE WHEN i.is_hidden = 1 THEN 1 ELSE 0 END), 0) AS hidden_count
       FROM saved_searches s
       LEFT JOIN search_items si ON si.search_id = s.id
       LEFT JOIN items i ON i.piece_id = si.piece_id
       GROUP BY s.id
       ORDER BY s.created_at ASC, s.id ASC`
    )
    .all();
  return results || [];
}

/**
 * Fetch a single saved search by ID.
 * @param {D1Database} db
 * @param {number} id
 * @returns {Promise<object | null>}
 */
export async function getSearchById(db, id) {
  return await db
    .prepare("SELECT * FROM saved_searches WHERE id = ?1")
    .bind(id)
    .first();
}

/**
 * Get global sidebar badge counts (new arrivals, favorites, ending soon, price drops, total active, hidden).
 * @param {D1Database} db
 * @returns {Promise<object>}
 */
export async function getSummaryCounts(db) {
  const now = nowIso();
  const in48h = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const [newRow, favRow, endingRow, allRow, hiddenRow, priceDropsRow] = await db.batch([
    db.prepare(
      `SELECT COUNT(DISTINCT si.piece_id) AS cnt
       FROM search_items si
       JOIN items i ON i.piece_id = si.piece_id
       WHERE si.is_new = 1 AND si.is_active = 1 AND i.is_hidden = 0`
    ),
    db.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE is_favorite = 1 AND is_hidden = 0`),
    db
      .prepare(
        `SELECT COUNT(DISTINCT i.piece_id) AS cnt
         FROM items i
         JOIN search_items si ON si.piece_id = i.piece_id AND si.is_active = 1
         WHERE i.is_hidden = 0 AND i.auction_at IS NOT NULL AND i.auction_at >= ?1 AND i.auction_at <= ?2`
      )
      .bind(now, in48h),
    db.prepare(
      `SELECT COUNT(DISTINCT si.piece_id) AS cnt
       FROM search_items si
       JOIN items i ON i.piece_id = si.piece_id
       WHERE si.is_active = 1 AND i.is_hidden = 0`
    ),
    db.prepare(`SELECT COUNT(*) AS cnt FROM items WHERE is_hidden = 1`),
    db.prepare(
      `SELECT COUNT(DISTINCT si.piece_id) AS cnt
       FROM search_items si
       JOIN items i ON i.piece_id = si.piece_id
       WHERE si.is_active = 1
         AND i.is_hidden = 0
         AND i.previous_price_cents IS NOT NULL
         AND i.price_cents IS NOT NULL
         AND i.price_cents < i.previous_price_cents`
    ),
  ]);

  return {
    total_new: Number(newRow.results?.[0]?.cnt || 0),
    total_favorites: Number(favRow.results?.[0]?.cnt || 0),
    total_ending_soon: Number(endingRow.results?.[0]?.cnt || 0),
    total_active: Number(allRow.results?.[0]?.cnt || 0),
    total_hidden: Number(hiddenRow.results?.[0]?.cnt || 0),
    total_price_drops: Number(priceDropsRow.results?.[0]?.cnt || 0),
  };
}

/**
 * Clean up items in `search_items` for a search that no longer match its
 * exclude_terms, UF, or min/max price filters (plus orphaned non-favorite items).
 * @param {D1Database} db
 * @param {object} search
 * @returns {Promise<{ removedCount: number, rowsRead: number, rowsWritten: number }>}
 */
export async function pruneExcludedItemsForSearch(db, search) {
  let rowsRead = 0;
  let rowsWritten = 0;
  if (!search || !search.id) return { removedCount: 0, rowsRead, rowsWritten };

  const res = await db
    .prepare(
      `SELECT i.piece_id, i.title, i.auction_house, i.price_cents, i.state_uf
       FROM search_items si
       JOIN items i ON i.piece_id = si.piece_id
       WHERE si.search_id = ?1`
    )
    .bind(search.id)
    .all();
  rowsRead += extractD1Meta(res).rowsRead;

  const dropIds = [];
  for (const row of res.results || []) {
    if (!itemMatchesSearchFilters(row, search)) {
      dropIds.push(row.piece_id);
    }
  }
  if (dropIds.length === 0) {
    return { removedCount: 0, rowsRead, rowsWritten };
  }

  const stmts = [];
  for (const idChunk of chunkArray(dropIds, QUERY_CHUNK_SIZE)) {
    const ph = idChunk.map((_, idx) => `?${idx + 2}`).join(",");
    stmts.push(
      db
        .prepare(`DELETE FROM search_items WHERE search_id = ?1 AND piece_id IN (${ph})`)
        .bind(search.id, ...idChunk)
    );
  }
  stmts.push(
    db.prepare(
      `DELETE FROM items
       WHERE is_favorite = 0
         AND is_hidden = 0
         AND piece_id NOT IN (SELECT DISTINCT piece_id FROM search_items)`
    )
  );
  const wm = await runBatched(db, stmts);
  rowsRead += wm.rowsRead;
  rowsWritten += wm.rowsWritten;

  return { removedCount: dropIds.length, rowsRead, rowsWritten };
}

export function parseCustomGroups(rawJson) {
  if (!rawJson) return [];
  let parsed = [];
  try {
    const val = JSON.parse(String(rawJson));
    if (Array.isArray(val)) parsed = val;
  } catch {
    return [];
  }
  const out = [];
  const seen = new Set();
  for (const item of parsed) {
    const name = String(item || "").trim().slice(0, 60);
    if (!name) continue;
    const low = name.toLowerCase();
    if (seen.has(low)) continue;
    seen.add(low);
    out.push(name);
  }
  return out;
}

/**
 * Create an empty group persisted in settings.custom_groups_json so users can drag searches into it.
 * @param {D1Database} db
 * @param {string} rawName
 * @returns {Promise<{ name: string }>}
 */
export async function createGroup(db, rawName) {
  const name = String(rawName || "").trim().slice(0, 60);
  if (!name) {
    const err = new Error("Group name is required");
    err.status = 400;
    throw err;
  }
  const settings = await getSettings(db);
  const existingCustom = parseCustomGroups(settings.custom_groups_json);
  const allGroups = await listGroupsWithCounts(db, settings.custom_groups_json);
  const exists = allGroups.find((g) => g.name.toLowerCase() === name.toLowerCase());
  if (exists) {
    return { name: exists.name };
  }
  if (allGroups.length >= MAX_GROUPS) {
    const err = new Error(`Group limit reached (max ${MAX_GROUPS})`);
    err.status = 429;
    throw err;
  }
  existingCustom.push(name);
  await updateSettings(db, { custom_groups_json: JSON.stringify(existingCustom) });
  return { name };
}

/**
 * List non-empty groups (plus empty custom groups) with deduplicated item counts.
 * @param {D1Database} db
 * @param {string} [customGroupsJson]
 * @returns {Promise<Array<object>>}
 */
export async function listGroupsWithCounts(db, customGroupsJson = "") {
  const { results } = await db
    .prepare(
      `SELECT
         TRIM(s.group_name) AS name,
         COUNT(DISTINCT s.id) AS search_count,
         COUNT(DISTINCT CASE WHEN i.is_hidden = 0 AND si.is_new = 1 AND si.is_active = 1 THEN si.piece_id END) AS new_count,
         COUNT(DISTINCT CASE WHEN i.is_hidden = 0 AND si.is_active = 1 THEN si.piece_id END) AS active_count,
         COUNT(DISTINCT CASE WHEN i.is_hidden = 0 AND si.is_active = 0 THEN si.piece_id END) AS ended_count,
         COUNT(DISTINCT CASE WHEN i.is_hidden = 1 THEN si.piece_id END) AS hidden_count
       FROM saved_searches s
       LEFT JOIN search_items si ON si.search_id = s.id
       LEFT JOIN items i ON i.piece_id = si.piece_id
       WHERE TRIM(COALESCE(s.group_name, '')) != ''
       GROUP BY TRIM(s.group_name)
       ORDER BY LOWER(TRIM(s.group_name)) ASC`
    )
    .all();

  const merged = [...(results || [])];
  const seen = new Set(merged.map((g) => String(g.name || "").toLowerCase()));
  for (const customName of parseCustomGroups(customGroupsJson)) {
    const low = customName.toLowerCase();
    if (!seen.has(low)) {
      seen.add(low);
      merged.push({
        name: customName,
        search_count: 0,
        new_count: 0,
        active_count: 0,
        ended_count: 0,
        hidden_count: 0,
      });
    }
  }
  merged.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
  return merged;
}

/**
 * Mark all new items across all searches in a group as seen.
 * @param {D1Database} db
 * @param {string} groupName
 */
export async function markGroupSeen(db, groupName) {
  const ts = nowIso();
  const cleanGroup = String(groupName || "").trim();
  if (!cleanGroup) return;
  await db
    .prepare(
      `UPDATE search_items
       SET is_new = 0, seen_at = ?1
       WHERE is_new = 1
         AND search_id IN (SELECT id FROM saved_searches WHERE TRIM(COALESCE(group_name, '')) = ?2)`
    )
    .bind(ts, cleanGroup)
    .run();
}

/**
 * Rename or ungroup all saved searches belonging to a group, and sync custom_groups_json.
 * @param {D1Database} db
 * @param {string} oldName
 * @param {string} newName
 */
export async function renameGroup(db, oldName, newName) {
  const ts = nowIso();
  const fromName = String(oldName || "").trim();
  const toName = String(newName || "").trim().slice(0, 60);
  if (!fromName) return;
  await db
    .prepare(
      `UPDATE saved_searches
       SET group_name = ?1, updated_at = ?2
       WHERE TRIM(COALESCE(group_name, '')) = ?3`
    )
    .bind(toName, ts, fromName)
    .run();

  const settings = await getSettings(db);
  const custom = parseCustomGroups(settings.custom_groups_json);
  const filtered = custom.filter((g) => g.toLowerCase() !== fromName.toLowerCase());
  if (toName && !filtered.some((g) => g.toLowerCase() === toName.toLowerCase())) {
    filtered.push(toName);
  }
  await updateSettings(db, { custom_groups_json: JSON.stringify(filtered) });
}

/**
 * Create a saved search.
 * @param {D1Database} db
 * @param {object} payload
 * @returns {Promise<object>}
 */
export async function createSearch(db, payload) {
  const countRow = await db
    .prepare("SELECT COUNT(*) AS cnt FROM saved_searches")
    .first();
  if (Number(countRow?.cnt || 0) >= MAX_SAVED_SEARCHES) {
    const err = new Error(`Saved search limit reached (max ${MAX_SAVED_SEARCHES})`);
    err.status = 429;
    throw err;
  }

  const ts = nowIso();
  const keyword = String(payload.keyword || "").trim();
  const name = String(payload.name || keyword).trim();
  const groupName = String(payload.group_name || "").trim().slice(0, 60);
  const excludeTerms = String(payload.exclude_terms || "").trim();
  const uf = payload.uf && payload.uf !== "*" ? String(payload.uf).trim().toUpperCase() : "*";
  const minPrice =
    payload.min_price !== null && payload.min_price !== undefined && payload.min_price !== ""
      ? Number(payload.min_price)
      : null;
  const maxPrice =
    payload.max_price !== null && payload.max_price !== undefined && payload.max_price !== ""
      ? Number(payload.max_price)
      : null;
  const source = payload.source === "pos" ? "pos" : "andamento";
  const sortMode = String(payload.sort_mode || "1") === "10" ? "10" : "1";
  const color = String(payload.color || "#2563eb").trim();
  const enabled = payload.enabled === false || payload.enabled === 0 ? 0 : 1;

  const res = await db
    .prepare(
      `INSERT INTO saved_searches
       (name, group_name, keyword, exclude_terms, uf, min_price, max_price, source, sort_mode, color, enabled, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
    )
    .bind(
      name,
      groupName,
      keyword,
      excludeTerms,
      uf,
      Number.isFinite(minPrice) ? Math.floor(minPrice) : null,
      Number.isFinite(maxPrice) ? Math.floor(maxPrice) : null,
      source,
      sortMode,
      color,
      enabled,
      ts,
      ts
    )
    .run();

  const id = res.meta?.last_row_id;
  return await getSearchById(db, id);
}

/**
 * Update an existing saved search and immediately prune any previously stored items
 * that violate updated exclude_terms / price / UF filters.
 * @param {D1Database} db
 * @param {number} id
 * @param {object} payload
 * @returns {Promise<{ search: object, pruned_count: number, rowsRead: number, rowsWritten: number } | null>}
 */
export async function updateSearch(db, id, payload) {
  const existing = await getSearchById(db, id);
  if (!existing) return null;

  const ts = nowIso();
  const keyword = payload.keyword !== undefined ? String(payload.keyword).trim() : existing.keyword;
  const name = payload.name !== undefined ? String(payload.name).trim() : existing.name;
  const groupName =
    payload.group_name !== undefined
      ? String(payload.group_name || "").trim().slice(0, 60)
      : String(existing.group_name || "");
  const excludeTerms =
    payload.exclude_terms !== undefined ? String(payload.exclude_terms).trim() : existing.exclude_terms;
  const uf =
    payload.uf !== undefined
      ? payload.uf && payload.uf !== "*"
        ? String(payload.uf).trim().toUpperCase()
        : "*"
      : existing.uf;
  const minPrice =
    payload.min_price !== undefined
      ? payload.min_price === null || payload.min_price === ""
        ? null
        : Math.floor(Number(payload.min_price))
      : existing.min_price;
  const maxPrice =
    payload.max_price !== undefined
      ? payload.max_price === null || payload.max_price === ""
        ? null
        : Math.floor(Number(payload.max_price))
      : existing.max_price;
  const source =
    payload.source !== undefined ? (payload.source === "pos" ? "pos" : "andamento") : existing.source;
  const sortMode =
    payload.sort_mode !== undefined ? (String(payload.sort_mode) === "10" ? "10" : "1") : existing.sort_mode;
  const color = payload.color !== undefined ? String(payload.color).trim() : existing.color;
  const enabled =
    payload.enabled !== undefined ? (payload.enabled === false || payload.enabled === 0 ? 0 : 1) : existing.enabled;

  const updRes = await db
    .prepare(
      `UPDATE saved_searches
       SET name = ?1, group_name = ?2, keyword = ?3, exclude_terms = ?4, uf = ?5, min_price = ?6, max_price = ?7,
           source = ?8, sort_mode = ?9, color = ?10, enabled = ?11, updated_at = ?12
       WHERE id = ?13`
    )
    .bind(
      name,
      groupName,
      keyword,
      excludeTerms,
      uf,
      Number.isFinite(minPrice) ? minPrice : null,
      Number.isFinite(maxPrice) ? maxPrice : null,
      source,
      sortMode,
      color,
      enabled,
      ts,
      id
    )
    .run();

  const updated = await getSearchById(db, id);
  const pruneRes = await pruneExcludedItemsForSearch(db, updated);
  const updMeta = extractD1Meta(updRes);
  return {
    search: updated,
    pruned_count: pruneRes.removedCount,
    rowsRead: updMeta.rowsRead + pruneRes.rowsRead + 2,
    rowsWritten: updMeta.rowsWritten + pruneRes.rowsWritten,
  };
}

/**
 * Delete a saved search and prune unreferenced non-favorite items.
 * @param {D1Database} db
 * @param {number} id
 */
export async function deleteSearch(db, id) {
  await db.batch([
    db.prepare("DELETE FROM search_items WHERE search_id = ?1").bind(id),
    db.prepare("DELETE FROM saved_searches WHERE id = ?1").bind(id),
    db.prepare(
      `DELETE FROM items
       WHERE is_favorite = 0
         AND is_hidden = 0
         AND piece_id NOT IN (SELECT DISTINCT piece_id FROM search_items)`
    ),
  ]);
}

/**
 * Scrape a saved search and apply minimal-write delta updates to D1.
 * @param {object} env
 * @param {object} search
 * @param {string} triggerType
 * @param {{ itemsPerFetch?: number }} [options]
 * @returns {Promise<object>}
 */
export async function syncSearch(env, search, triggerType = "manual", options = {}) {
  const db = env.DB;
  const ts = nowIso();
  const itemsPerFetch = Number(options.itemsPerFetch || 84);
  let rowsRead = 0;
  let rowsWritten = 0;

  if (env.DISABLE_QUOTA !== "true") {
    const quotaGate = await checkDailyQuota(db, {
      kind: "scrape",
      estimatedWrites: Math.max(40, itemsPerFetch * 2 + 20),
      estimatedReads: 1500,
    });
    if (!quotaGate.ok) {
      return {
        ok: false,
        search_id: search.id,
        quota_exceeded: true,
        retry_after_seconds: quotaGate.retryAfter,
        error: quotaGate.error,
      };
    }
  }

  try {
    const { items, totalRemoteCount, sourceUrl, durationMs } = await scrapeSearch(
      search,
      itemsPerFetch
    );

    const scrapedIds = items.map((it) => it.piece_id);
    const existingItemsMap = new Map();
    const existingLinksMap = new Map();

    // Read existing items & search links in chunked IN queries (zero unnecessary writes)
    for (const idChunk of chunkArray(scrapedIds, QUERY_CHUNK_SIZE)) {
      const placeholders = idChunk.map((_, idx) => `?${idx + 1}`).join(",");
      const itemsQuery = db
        .prepare(
          `SELECT piece_id, title, image_url, price_cents, auction_at, badge, auction_date_raw
           FROM items WHERE piece_id IN (${placeholders})`
        )
        .bind(...idChunk);

      const linksQuery = db
        .prepare(
          `SELECT piece_id, is_new, is_active FROM search_items
           WHERE search_id = ?1 AND piece_id IN (${idChunk
             .map((_, idx) => `?${idx + 2}`)
             .join(",")})`
        )
        .bind(search.id, ...idChunk);

      const batchRes = await db.batch([itemsQuery, linksQuery]);
      rowsRead += extractD1Meta(batchRes).rowsRead;
      const [itemsRes, linksRes] = batchRes;
      for (const row of itemsRes.results || []) {
        existingItemsMap.set(row.piece_id, row);
      }
      for (const row of linksRes.results || []) {
        existingLinksMap.set(row.piece_id, row);
      }
    }

    // Enforce MAX_STORED_ITEMS (auto-prune oldest non-favorite ended items when needed)
    let incomingNewCount = 0;
    for (const item of items) {
      if (!existingItemsMap.has(item.piece_id)) incomingNewCount++;
    }
    let allowedNewItemInserts = incomingNewCount;
    if (incomingNewCount > 0) {
      const cntRes = await db.prepare("SELECT COUNT(*) AS cnt FROM items").all();
      rowsRead += extractD1Meta(cntRes).rowsRead + 1;
      const currentItemCount = Number(cntRes?.results?.[0]?.cnt || 0);
      if (currentItemCount + incomingNewCount > MAX_STORED_ITEMS) {
        const excess = currentItemCount + incomingNewCount - MAX_STORED_ITEMS;
        const pruneRes = await db
          .prepare(
            `DELETE FROM items
             WHERE piece_id IN (
               SELECT i.piece_id FROM items i
               WHERE i.is_favorite = 0
                 AND i.is_hidden = 0
                 AND NOT EXISTS (
                   SELECT 1 FROM search_items si WHERE si.piece_id = i.piece_id AND si.is_active = 1
                 )
               ORDER BY i.last_seen_at ASC
               LIMIT ?1
             )`
          )
          .bind(excess)
          .run();
        const pm = extractD1Meta(pruneRes);
        rowsRead += pm.rowsRead;
        rowsWritten += pm.rowsWritten;

        const reCntRes = await db.prepare("SELECT COUNT(*) AS cnt FROM items").all();
        rowsRead += extractD1Meta(reCntRes).rowsRead + 1;
        const remainingRoom = Math.max(0, MAX_STORED_ITEMS - Number(reCntRes?.results?.[0]?.cnt || 0));
        allowedNewItemInserts = Math.min(incomingNewCount, remainingRoom);
        if (allowedNewItemInserts < incomingNewCount) {
          console.warn(
            JSON.stringify({
              event: "stored_items_cap_reached",
              max: MAX_STORED_ITEMS,
              incomingNewCount,
              allowedNewItemInserts,
            })
          );
        }
      }
    }

    const statements = [];
    let newMatches = 0;
    let priceChanges = 0;
    let insertedNewItems = 0;
    const markNewOnInsert = Number(search.is_initialized) === 1 ? 1 : 0;
    const endedCutoffIso = new Date(Date.now() - ENDED_GRACE_MS).toISOString();

    for (const item of items) {
      const existingItem = existingItemsMap.get(item.piece_id);
      const isItemActive =
        item.auction_at && item.auction_at < endedCutoffIso ? 0 : 1;
      let hasItemRow = Boolean(existingItem);

      if (!existingItem) {
        if (insertedNewItems < allowedNewItemInserts) {
          insertedNewItems++;
          hasItemRow = true;
          statements.push(
            db
              .prepare(
                `INSERT INTO items
                 (piece_id, auction_id, title, image_url, catalog_url, auction_house, auction_house_url,
                  state_uf, auction_date_raw, auction_at, price_cents, badge, first_seen_at, last_seen_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)`
              )
              .bind(
                item.piece_id,
                item.auction_id,
                item.title,
                item.image_url,
                item.catalog_url,
                item.auction_house,
                item.auction_house_url,
                item.state_uf,
                item.auction_date_raw,
                item.auction_at,
                item.price_cents,
                item.badge,
                ts,
                ts
              )
          );
        }
      } else {
        const priceChanged =
          item.price_cents !== null &&
          existingItem.price_cents !== null &&
          item.price_cents !== existingItem.price_cents;
        const metaChanged =
          priceChanged ||
          item.title !== existingItem.title ||
          item.auction_at !== existingItem.auction_at ||
          item.badge !== existingItem.badge ||
          item.auction_date_raw !== existingItem.auction_date_raw ||
          (item.price_cents !== null && existingItem.price_cents === null);

        if (metaChanged) {
          if (priceChanged) {
            priceChanges++;
            statements.push(
              db
                .prepare(
                  `UPDATE items
                   SET title = ?1, image_url = ?2, catalog_url = ?3, auction_house = ?4,
                       auction_house_url = ?5, state_uf = ?6, auction_date_raw = ?7,
                       auction_at = ?8, previous_price_cents = price_cents, price_cents = ?9,
                       price_changed_at = ?10, badge = ?11, last_seen_at = ?12
                   WHERE piece_id = ?13`
                )
                .bind(
                  item.title,
                  item.image_url,
                  item.catalog_url,
                  item.auction_house,
                  item.auction_house_url,
                  item.state_uf,
                  item.auction_date_raw,
                  item.auction_at,
                  item.price_cents,
                  ts,
                  item.badge,
                  ts,
                  item.piece_id
                )
            );
          } else {
            statements.push(
              db
                .prepare(
                  `UPDATE items
                   SET title = ?1, image_url = ?2, catalog_url = ?3, auction_house = ?4,
                       auction_house_url = ?5, state_uf = ?6, auction_date_raw = ?7,
                       auction_at = ?8, price_cents = COALESCE(?9, price_cents),
                       badge = ?10, last_seen_at = ?11
                   WHERE piece_id = ?12`
                )
                .bind(
                  item.title,
                  item.image_url,
                  item.catalog_url,
                  item.auction_house,
                  item.auction_house_url,
                  item.state_uf,
                  item.auction_date_raw,
                  item.auction_at,
                  item.price_cents,
                  item.badge,
                  ts,
                  item.piece_id
                )
            );
          }
        }
      }

      if (!hasItemRow) continue;

      const existingLink = existingLinksMap.get(item.piece_id);
      if (!existingLink) {
        if (markNewOnInsert === 1) newMatches++;
        statements.push(
          db
            .prepare(
              `INSERT INTO search_items (search_id, piece_id, is_new, is_active, matched_at)
               VALUES (?1, ?2, ?3, ?4, ?5)`
            )
            .bind(search.id, item.piece_id, markNewOnInsert, isItemActive, ts)
        );
      } else if (Number(existingLink.is_active) !== isItemActive) {
        statements.push(
          db
            .prepare(
              `UPDATE search_items SET is_active = ?1 WHERE search_id = ?2 AND piece_id = ?3`
            )
            .bind(isItemActive, search.id, item.piece_id)
        );
      }
    }

    // Mark previously active search items whose auction ended > 2h ago as ended
    statements.push(
      db
        .prepare(
          `UPDATE search_items
           SET is_active = 0
           WHERE search_id = ?1
             AND is_active = 1
             AND piece_id IN (
               SELECT piece_id FROM items WHERE auction_at IS NOT NULL AND auction_at < ?2
             )`
        )
        .bind(search.id, endedCutoffIso)
    );

    // Update search metadata
    statements.push(
      db
        .prepare(
          `UPDATE saved_searches
           SET is_initialized = 1,
               total_remote_count = ?1,
               last_synced_at = ?2,
               last_new_count = ?3,
               last_error = NULL,
               updated_at = ?4
           WHERE id = ?5`
        )
        .bind(totalRemoteCount, ts, newMatches, ts, search.id)
    );

    // Insert sync log, prune old logs beyond MAX_SYNC_LOGS_HISTORY, prune old daily_quota
    const cutoffQuotaDay = utcDayKey(Date.now() - MAX_QUOTA_HISTORY_DAYS * 86400000);
    statements.push(
      db
        .prepare(
          `INSERT INTO sync_logs
           (trigger_type, search_id, search_name, fetched_count, new_count, price_changes, duration_ms, status, created_at)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'ok', ?8)`
        )
        .bind(
          triggerType,
          search.id,
          search.name,
          items.length,
          newMatches,
          priceChanges,
          durationMs,
          ts
        )
    );
    statements.push(
      db
        .prepare(
          `DELETE FROM sync_logs WHERE id NOT IN (SELECT id FROM sync_logs ORDER BY id DESC LIMIT ?1)`
        )
        .bind(MAX_SYNC_LOGS_HISTORY)
    );
    statements.push(
      db.prepare(`DELETE FROM daily_quota WHERE utc_day < ?1`).bind(cutoffQuotaDay)
    );

    const writeMeta = await runBatched(db, statements);
    rowsRead += writeMeta.rowsRead;
    rowsWritten += writeMeta.rowsWritten;

    const pruneRes = await pruneExcludedItemsForSearch(db, search);
    rowsRead += pruneRes.rowsRead;
    rowsWritten += pruneRes.rowsWritten;

    await recordDailyQuota(db, {
      apiRequests: 0,
      scrapeRuns: 1,
      rowsWritten,
      rowsRead,
    });

    const logEntry = {
      event: "sync_search_ok",
      triggerType,
      searchId: search.id,
      searchName: search.name,
      fetchedCount: items.length,
      totalRemoteCount,
      newMatches,
      priceChanges,
      prunedCount: pruneRes.removedCount,
      durationMs,
      rowsRead,
      rowsWritten,
      sourceUrl,
    };
    console.log(JSON.stringify(logEntry));

    return {
      ok: true,
      search_id: search.id,
      fetched_count: items.length,
      total_remote_count: totalRemoteCount,
      new_count: newMatches,
      price_changes: priceChanges,
      pruned_count: pruneRes.removedCount,
      duration_ms: durationMs,
      last_synced_at: ts,
      initialized: Number(search.is_initialized) === 0,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      const errBatch = await db.batch([
        db
          .prepare(
            `UPDATE saved_searches SET last_error = ?1, updated_at = ?2 WHERE id = ?3`
          )
          .bind(message.slice(0, 400), ts, search.id),
        db
          .prepare(
            `INSERT INTO sync_logs
             (trigger_type, search_id, search_name, fetched_count, new_count, price_changes, duration_ms, status, error_message, created_at)
             VALUES (?1, ?2, ?3, 0, 0, 0, 0, 'error', ?4, ?5)`
          )
          .bind(triggerType, search.id, search.name, message.slice(0, 400), ts),
      ]);
      const em = extractD1Meta(errBatch);
      await recordDailyQuota(db, {
        apiRequests: 0,
        scrapeRuns: 1,
        rowsWritten: rowsWritten + em.rowsWritten,
        rowsRead: rowsRead + em.rowsRead,
      });
    } catch {
      // ignore secondary logging failure
    }

    console.error(
      JSON.stringify({
        event: "sync_search_error",
        triggerType,
        searchId: search.id,
        searchName: search.name,
        error: message,
      })
    );

    return {
      ok: false,
      search_id: search.id,
      error: message,
    };
  }
}

/**
 * Staggered cron worker: runs at most 3 due searches per 15-minute cron tick
 * to stay comfortably inside Cloudflare Free Tier 10 ms CPU, 50 subrequests, and daily D1 limits.
 * @param {object} env
 */
export async function runScheduledSync(env) {
  const db = env.DB;
  const settings = await getSettings(db);
  const autoEnabled = settings.auto_sync_enabled === "true";
  const intervalHours = Number(settings.refresh_interval_hours || "4");
  const itemsPerFetch = Number(settings.items_per_fetch || "84");

  if (!autoEnabled || !Number.isFinite(intervalHours) || intervalHours <= 0) {
    console.log(
      JSON.stringify({
        event: "cron_skipped",
        reason: "auto_sync_disabled",
        autoEnabled,
        intervalHours,
      })
    );
    return;
  }

  if (env.DISABLE_QUOTA !== "true") {
    const gate = await checkDailyQuota(db, {
      kind: "scrape",
      estimatedWrites: Math.max(40, itemsPerFetch * 2 + 20),
      estimatedReads: 1500,
    });
    if (!gate.ok) {
      console.log(
        JSON.stringify({
          event: "cron_skipped",
          reason: "daily_quota_reached",
          error: gate.error,
          retryAfter: gate.retryAfter,
        })
      );
      return;
    }
  }

  const cutoffIso = new Date(
    Date.now() - intervalHours * 60 * 60 * 1000
  ).toISOString();

  const { results: dueSearches } = await db
    .prepare(
      `SELECT * FROM saved_searches
       WHERE enabled = 1
         AND (last_synced_at IS NULL OR last_synced_at <= ?1)
       ORDER BY COALESCE(last_synced_at, '') ASC, id ASC
       LIMIT 3`
    )
    .bind(cutoffIso)
    .all();

  if (!dueSearches || dueSearches.length === 0) {
    // Avoid unnecessary D1 writes every 15 minutes when no searches are due
    return;
  }

  const results = [];
  for (const search of dueSearches) {
    if (env.DISABLE_QUOTA !== "true") {
      const gate = await checkDailyQuota(db, {
        kind: "scrape",
        estimatedWrites: Math.max(40, itemsPerFetch * 2 + 20),
        estimatedReads: 1500,
      });
      if (!gate.ok) {
        console.log(
          JSON.stringify({
            event: "cron_stopped_mid_tick",
            reason: "daily_quota_reached",
            error: gate.error,
          })
        );
        break;
      }
    }
    const res = await syncSearch(env, search, "cron", { itemsPerFetch });
    results.push(res);
  }

  if (results.length > 0) {
    const okCount = results.filter((r) => r.ok).length;
    const newSum = results.reduce((acc, r) => acc + (r.new_count || 0), 0);
    await updateSettings(db, {
      last_cron_at: nowIso(),
      last_cron_summary: `${okCount}/${results.length} synced, +${newSum} new`,
    });
  }
}

/**
 * Query tracked items for a view ('new', 'favorites', 'ending', 'price_drops', 'all', 'hidden', 'group', or 'search').
 * @param {D1Database} db
 * @param {object} opts
 * @returns {Promise<Array<object>>}
 */
export async function listItems(db, opts = {}) {
  const view = String(opts.view || "new");
  const searchId = opts.searchId ? Number(opts.searchId) : null;
  const group = opts.group ? String(opts.group).trim() : "";
  const tab = String(opts.tab || "all"); // 'new' | 'active' | 'ended' | 'all'
  const uf = opts.uf && opts.uf !== "*" ? String(opts.uf).trim().toUpperCase() : "";
  const q = String(opts.q || "").trim();
  const sort = String(opts.sort || "newest");
  const limit = Math.min(250, Math.max(1, Number(opts.limit || 200)));
  const maxPriceRaw =
    opts.maxPrice !== undefined && opts.maxPrice !== null && opts.maxPrice !== ""
      ? Number(opts.maxPrice)
      : null;
  const maxPriceCents =
    Number.isFinite(maxPriceRaw) && maxPriceRaw > 0 ? Math.round(maxPriceRaw * 100) : null;

  const where = [];
  const binds = [];
  let p = 1;

  if (view === "hidden") {
    where.push("i.is_hidden = 1");
  } else if (view === "favorites") {
    where.push("i.is_favorite = 1 AND i.is_hidden = 0");
  } else if (view === "group" && group) {
    where.push(tab === "hidden" ? "i.is_hidden = 1" : "i.is_hidden = 0");
    where.push(`EXISTS (
      SELECT 1 FROM search_items si2
      JOIN saved_searches ss2 ON ss2.id = si2.search_id
      WHERE si2.piece_id = i.piece_id AND TRIM(COALESCE(ss2.group_name, '')) = ?${p}
      ${tab === "new" ? "AND si2.is_new = 1 AND si2.is_active = 1" : ""}
      ${tab === "active" ? "AND si2.is_active = 1" : ""}
      ${tab === "ended" ? "AND si2.is_active = 0" : ""}
    )`);
    binds.push(group);
    p++;
  } else if (view === "search" && searchId) {
    where.push(tab === "hidden" ? "i.is_hidden = 1" : "i.is_hidden = 0");
    where.push(`EXISTS (
      SELECT 1 FROM search_items si2
      WHERE si2.piece_id = i.piece_id AND si2.search_id = ?${p}
      ${tab === "new" ? "AND si2.is_new = 1 AND si2.is_active = 1" : ""}
      ${tab === "active" ? "AND si2.is_active = 1" : ""}
      ${tab === "ended" ? "AND si2.is_active = 0" : ""}
    )`);
    binds.push(searchId);
    p++;
  } else if (view === "new") {
    where.push("i.is_hidden = 0");
    where.push(
      `EXISTS (SELECT 1 FROM search_items si2 WHERE si2.piece_id = i.piece_id AND si2.is_new = 1 AND si2.is_active = 1)`
    );
  } else if (view === "ending") {
    const now = nowIso();
    const in48h = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    where.push("i.is_hidden = 0");
    where.push(
      `EXISTS (SELECT 1 FROM search_items si2 WHERE si2.piece_id = i.piece_id AND si2.is_active = 1)`
    );
    where.push(`i.auction_at IS NOT NULL AND i.auction_at >= ?${p} AND i.auction_at <= ?${p + 1}`);
    binds.push(now, in48h);
    p += 2;
  } else if (view === "price_drops") {
    where.push("i.is_hidden = 0");
    where.push(
      "i.previous_price_cents IS NOT NULL AND i.price_cents IS NOT NULL AND i.price_cents < i.previous_price_cents"
    );
    where.push(
      `EXISTS (SELECT 1 FROM search_items si2 WHERE si2.piece_id = i.piece_id AND si2.is_active = 1)`
    );
  } else {
    // 'all'
    where.push("i.is_hidden = 0");
    where.push(
      `EXISTS (SELECT 1 FROM search_items si2 WHERE si2.piece_id = i.piece_id AND si2.is_active = 1)`
    );
  }

  if (uf) {
    where.push(`i.state_uf = ?${p}`);
    binds.push(uf);
    p++;
  }

  if (q) {
    where.push(`(LOWER(i.title) LIKE ?${p} OR LOWER(i.auction_house) LIKE ?${p} OR LOWER(i.notes) LIKE ?${p})`);
    binds.push(`%${q.toLowerCase()}%`);
    p++;
  }

  if (maxPriceCents !== null) {
    where.push(`i.price_cents IS NOT NULL AND i.price_cents <= ?${p}`);
    binds.push(maxPriceCents);
    p++;
  }

  let orderBy =
    view === "hidden" || tab === "hidden"
      ? "COALESCE(i.hidden_at, i.first_seen_at) DESC, CAST(i.piece_id AS INTEGER) DESC"
      : view === "price_drops"
        ? "COALESCE(i.price_changed_at, i.first_seen_at) DESC, CAST(i.piece_id AS INTEGER) DESC"
        : "i.first_seen_at DESC, CAST(i.piece_id AS INTEGER) DESC";
  if (sort === "auction_soon") {
    orderBy = "CASE WHEN i.auction_at IS NULL THEN 1 ELSE 0 END ASC, i.auction_at ASC, i.first_seen_at DESC";
  } else if (sort === "price_asc") {
    orderBy = "CASE WHEN i.price_cents IS NULL THEN 1 ELSE 0 END ASC, i.price_cents ASC, i.first_seen_at DESC";
  } else if (sort === "price_desc") {
    orderBy = "CASE WHEN i.price_cents IS NULL THEN 1 ELSE 0 END ASC, i.price_cents DESC, i.first_seen_at DESC";
  } else if (sort === "price_changed") {
    orderBy =
      "CASE WHEN i.price_changed_at IS NULL THEN 1 ELSE 0 END ASC, i.price_changed_at DESC, i.first_seen_at DESC";
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const sql = `
    SELECT
      i.*,
      GROUP_CONCAT(s.id || '::' || s.name || '::' || s.color || '::' || si.is_new || '::' || si.is_active || '::' || TRIM(COALESCE(s.group_name, '')), '||') AS matched_searches_raw
    FROM items i
    LEFT JOIN search_items si ON si.piece_id = i.piece_id
    LEFT JOIN saved_searches s ON s.id = si.search_id
    ${whereSql}
    GROUP BY i.piece_id
    ORDER BY ${orderBy}
    LIMIT ?${p}
  `;
  binds.push(limit);

  const { results } = await db.prepare(sql).bind(...binds).all();

  return (results || []).map((row) => {
    const matches = [];
    if (row.matched_searches_raw) {
      for (const entry of String(row.matched_searches_raw).split("||")) {
        const [sid, sname, scolor, isNew, isActive, sgroup] = entry.split("::");
        if (sid) {
          matches.push({
            search_id: Number(sid),
            name: sname || "",
            color: scolor || "#2563eb",
            is_new: Number(isNew) === 1,
            is_active: Number(isActive) === 1,
            group_name: sgroup || "",
          });
        }
      }
    }
    const { matched_searches_raw, ...cleanRow } = row;
    const isNewForContext = searchId
      ? matches.some((m) => m.search_id === searchId && m.is_new)
      : group
        ? matches.some((m) => m.group_name === group && m.is_new)
        : matches.some((m) => m.is_new);
    return {
      ...cleanRow,
      is_new: isNewForContext,
      matched_searches: matches,
    };
  });
}

/**
 * Mark all new items in a saved search as seen.
 * @param {D1Database} db
 * @param {number} searchId
 */
export async function markSearchSeen(db, searchId) {
  const ts = nowIso();
  await db
    .prepare(
      `UPDATE search_items SET is_new = 0, seen_at = ?1 WHERE search_id = ?2 AND is_new = 1`
    )
    .bind(ts, searchId)
    .run();
}

/**
 * Mark all new items across all searches as seen.
 * @param {D1Database} db
 */
export async function markAllSeen(db) {
  const ts = nowIso();
  await db
    .prepare(`UPDATE search_items SET is_new = 0, seen_at = ?1 WHERE is_new = 1`)
    .bind(ts)
    .run();
}

/**
 * Toggle seen/new state for a single item (optionally scoped to a search).
 * @param {D1Database} db
 * @param {string} pieceId
 * @param {boolean} isNew
 * @param {number | null} searchId
 */
export async function setItemSeenState(db, pieceId, isNew, searchId = null) {
  const ts = nowIso();
  if (searchId) {
    await db
      .prepare(
        `UPDATE search_items SET is_new = ?1, seen_at = ?2 WHERE piece_id = ?3 AND search_id = ?4`
      )
      .bind(isNew ? 1 : 0, isNew ? null : ts, pieceId, searchId)
      .run();
  } else {
    await db
      .prepare(`UPDATE search_items SET is_new = ?1, seen_at = ?2 WHERE piece_id = ?3`)
      .bind(isNew ? 1 : 0, isNew ? null : ts, pieceId)
      .run();
  }
}

/**
 * Update favorite, notes, and/or max_bid_cents on an item.
 * @param {D1Database} db
 * @param {string} pieceId
 * @param {object} payload
 * @returns {Promise<object | null>}
 */
export async function updateItemFavorite(db, pieceId, payload) {
  const existing = await db
    .prepare("SELECT * FROM items WHERE piece_id = ?1")
    .bind(pieceId)
    .first();
  if (!existing) return null;

  const ts = nowIso();
  const isFav =
    payload.is_favorite !== undefined
      ? payload.is_favorite
        ? 1
        : 0
      : existing.is_favorite;
  const favoritedAt =
    payload.is_favorite !== undefined
      ? isFav
        ? existing.favorited_at || ts
        : null
      : existing.favorited_at;
  const notes =
    payload.notes !== undefined ? String(payload.notes).slice(0, 2000) : existing.notes;
  const maxBidCents =
    payload.max_bid_cents !== undefined
      ? payload.max_bid_cents === null || payload.max_bid_cents === ""
        ? null
        : Math.max(0, Math.round(Number(payload.max_bid_cents)))
      : existing.max_bid_cents;

  await db
    .prepare(
      `UPDATE items
       SET is_favorite = ?1, favorited_at = ?2, notes = ?3, max_bid_cents = ?4
       WHERE piece_id = ?5`
    )
    .bind(
      isFav,
      favoritedAt,
      notes,
      Number.isFinite(maxBidCents) ? maxBidCents : null,
      pieceId
    )
    .run();

  return await db
    .prepare("SELECT * FROM items WHERE piece_id = ?1")
    .bind(pieceId)
    .first();
}

/**
 * Hide ("not interested") or restore an item without removing it from DB
 * so future scrapes keep it hidden until restored.
 * @param {D1Database} db
 * @param {string} pieceId
 * @param {boolean} isHidden
 * @returns {Promise<object | null>}
 */
export async function updateItemHidden(db, pieceId, isHidden) {
  const existing = await db
    .prepare("SELECT * FROM items WHERE piece_id = ?1")
    .bind(pieceId)
    .first();
  if (!existing) return null;

  const ts = nowIso();
  const hideFlag = isHidden ? 1 : 0;
  const hiddenAt = hideFlag ? existing.hidden_at || ts : null;

  const stmts = [
    db
      .prepare(`UPDATE items SET is_hidden = ?1, hidden_at = ?2 WHERE piece_id = ?3`)
      .bind(hideFlag, hiddenAt, pieceId),
  ];
  if (hideFlag === 1) {
    stmts.push(
      db
        .prepare(
          `UPDATE search_items SET is_new = 0, seen_at = COALESCE(seen_at, ?1) WHERE piece_id = ?2 AND is_new = 1`
        )
        .bind(ts, pieceId)
    );
  }
  await db.batch(stmts);

  return await db
    .prepare("SELECT * FROM items WHERE piece_id = ?1")
    .bind(pieceId)
    .first();
}

/**
 * List recent sync logs.
 * @param {D1Database} db
 * @param {number} limit
 * @returns {Promise<Array<object>>}
 */
export async function listSyncLogs(db, limit = 40) {
  const { results } = await db
    .prepare(`SELECT * FROM sync_logs ORDER BY id DESC LIMIT ?1`)
    .bind(Math.min(100, Math.max(1, limit)))
    .all();
  return results || [];
}
