/**
 * Self-contained OS-adaptive web application UI and PWA shell for LeilõesBR Radar.
 * Zero external CDN dependencies; supports Safari Dark Mode, macOS/iOS Liquid Glass,
 * Windows 11 Fluent 2, Android Material You, and iOS/Android/Windows PWA install.
 */

export function renderFaviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2563eb"/>
      <stop offset="100%" stop-color="#4f46e5"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="16" fill="url(#g)"/>
  <circle cx="32" cy="32" r="18" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="2.5"/>
  <circle cx="32" cy="32" r="10" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="2.5"/>
  <circle cx="32" cy="32" r="3.5" fill="#ffffff"/>
  <path d="M32 32 L45 19" stroke="#93c5fd" stroke-width="3" stroke-linecap="round"/>
  <circle cx="45" cy="19" r="3.5" fill="#fbbf24"/>
</svg>`;
}

export function renderManifestJson() {
  return JSON.stringify(
    {
      id: "/",
      name: "LeilõesBR Radar",
      short_name: "LeilõesBR",
      description: "Saved keyword searches, new lot deltas, and favorites for LeilõesBR.",
      start_url: "/",
      scope: "/",
      display: "standalone",
      display_override: ["window-controls-overlay", "standalone"],
      orientation: "any",
      background_color: "#141414",
      theme_color: "#1c1c1e",
      icons: [
        {
          src: "/icon-192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/icon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
        {
          src: "/favicon.svg",
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any",
        },
      ],
    },
    null,
    2
  );
}

export function renderServiceWorkerJs() {
  return `const CACHE_NAME = "lbr-icons-v1";
const ICON_PATHS = new Set(["/favicon.svg", "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png"]);

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (ICON_PATHS.has(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => new Response(
        '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>Offline — LeilõesBR Radar</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div><h2 style="margin:0 0 8px">You appear to be offline</h2><p style="opacity:.7;margin:0 0 16px">Reconnect to refresh live auction lots.</p><button onclick="location.reload()" style="padding:10px 18px;border-radius:999px;border:1px solid currentColor;background:transparent;font:inherit;cursor:pointer">Retry</button></div></body>',
        { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
      ))
    );
  }
});
`;
}

export function renderAppHtml() {
  return String.raw`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="color-scheme" content="light dark" />
  <meta id="themeColorMeta" name="theme-color" content="#f2f2f7" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="LeilõesBR" />
  <title>LeilõesBR Radar</title>
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />
  <script>
    (function() {
      var ua = (navigator.userAgent || "").toLowerCase();
      var plat = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "").toLowerCase();
      var detected = (/android/.test(ua) || /android/.test(plat)) ? "android"
        : (/mac|iphone|ipad|ipod|darwin/.test(ua) || /mac|iphone|ipad|ipod/.test(plat)) ? "apple"
        : "windows";
      var modeP = "auto";
      var modeT = "auto";
      try {
        modeP = localStorage.getItem("lbr_platform") || "auto";
        var savedT = localStorage.getItem("lbr_theme_mode");
        if (savedT === "auto" || savedT === "light" || savedT === "dark") modeT = savedT;
      } catch (e) {}
      var p = (modeP === "apple" || modeP === "windows" || modeP === "android") ? modeP : detected;
      var sysDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      var t = (modeT === "light" || modeT === "dark") ? modeT : (sysDark ? "dark" : "light");
      var isAppleMob = /iphone|ipad|ipod/.test(ua) || (plat.indexOf("mac") !== -1 && (navigator.maxTouchPoints || 0) > 1);
      var r = document.documentElement;
      r.setAttribute("data-platform", p);
      r.setAttribute("data-theme", t);
      r.setAttribute("data-theme-mode", modeT);
      if (isAppleMob) r.setAttribute("data-apple-mobile", "true");
      if ((window.navigator && window.navigator.standalone === true) ||
          (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)) {
        r.classList.add("pwa-standalone");
      }
      r.style.colorScheme = t;
      var cs = document.querySelector('meta[name="color-scheme"]');
      if (cs) cs.setAttribute("content", t);
      var tc = document.getElementById("themeColorMeta");
      if (tc) {
        var map = {
          apple: { light: "#f2f2f7", dark: isAppleMob ? "#000000" : "#1c1c1e" },
          windows: { light: "#f3f3f3", dark: "#202020" },
          android: { light: "#f2f3fa", dark: "#191c20" }
        };
        tc.setAttribute("content", (map[p] && map[p][t]) || "#1c1c1e");
      }
    })();
  </script>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f4f6fa;
      --surface: #ffffff;
      --surface-2: #f8fafc;
      --surface-hover: #f1f5f9;
      --border: #e2e8f0;
      --border-strong: #cbd5e1;
      --text: #0f172a;
      --text-muted: #475569;
      --text-subtle: #64748b;
      --accent: #2563eb;
      --accent-hover: #1d4ed8;
      --accent-soft: #eff6ff;
      --success: #16a34a;
      --success-soft: #dcfce7;
      --warn: #d97706;
      --warn-soft: #fef3c7;
      --danger: #dc2626;
      --danger-soft: #fee2e2;
      --fav: #e11d48;
      --fav-soft: #ffe4e6;
      --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.05);
      --shadow-md: 0 8px 24px rgba(15, 23, 42, 0.08);
      --shadow-lg: 0 20px 50px rgba(15, 23, 42, 0.18);
      --radius: 12px;
      --sidebar-w: 280px;
      --header-h: 64px;
      --subbar-h: 52px;
      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }

    html[data-theme="light"] {
      color-scheme: light;
    }

    html[data-theme="dark"] {
      color-scheme: dark;
      --bg: #141414;
      --surface: #1c1c1e;
      --surface-2: #242426;
      --surface-hover: #2c2c2e;
      --border: rgba(255, 255, 255, 0.10);
      --border-strong: rgba(255, 255, 255, 0.20);
      --text: #f5f5f7;
      --text-muted: #c7c7cc;
      --text-subtle: #8e8e93;
      --accent: #0a84ff;
      --accent-hover: #409cff;
      --accent-soft: rgba(10, 132, 255, 0.18);
      --success: #30d158;
      --success-soft: rgba(48, 209, 88, 0.18);
      --warn: #ff9f0a;
      --warn-soft: rgba(255, 159, 10, 0.18);
      --danger: #ff453a;
      --danger-soft: rgba(255, 69, 58, 0.18);
      --fav: #ff375f;
      --fav-soft: rgba(255, 55, 95, 0.18);
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
      --shadow-md: 0 8px 24px rgba(0, 0, 0, 0.45);
      --shadow-lg: 0 24px 60px rgba(0, 0, 0, 0.65);
    }

    /* Native OS Palettes: Apple Liquid Glass (macOS / iOS HIG) */
    html[data-platform="apple"] {
      --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Helvetica Neue", sans-serif;
      --bg: #f2f2f7;
      --surface: rgba(255, 255, 255, 0.78);
      --surface-2: rgba(242, 242, 247, 0.74);
      --surface-hover: rgba(0, 0, 0, 0.045);
      --border: rgba(60, 60, 67, 0.12);
      --border-strong: rgba(60, 60, 67, 0.22);
      --text: #1d1d1f;
      --text-muted: rgba(60, 60, 67, 0.74);
      --text-subtle: rgba(60, 60, 67, 0.54);
      --accent: #007aff;
      --accent-hover: #0066d6;
      --accent-soft: rgba(0, 122, 255, 0.13);
      --success: #248a3d;
      --success-soft: rgba(52, 199, 89, 0.16);
      --warn: #b25000;
      --warn-soft: rgba(255, 149, 0, 0.16);
      --danger: #d70015;
      --danger-soft: rgba(255, 59, 48, 0.15);
      --fav: #ff2d55;
      --fav-soft: rgba(255, 45, 85, 0.15);
      --radius: 16px;
    }
    html[data-platform="apple"][data-theme="dark"] {
      --bg: #141414;
      --surface: rgba(28, 28, 30, 0.78);
      --surface-2: rgba(44, 44, 46, 0.72);
      --surface-hover: rgba(255, 255, 255, 0.08);
      --border: rgba(255, 255, 255, 0.11);
      --border-strong: rgba(255, 255, 255, 0.20);
      --text: #ffffff;
      --text-muted: rgba(235, 235, 245, 0.70);
      --text-subtle: rgba(235, 235, 245, 0.46);
      --accent: #0a84ff;
      --accent-hover: #409cff;
      --accent-soft: rgba(10, 132, 255, 0.18);
      --success: #30d158;
      --success-soft: rgba(48, 209, 88, 0.18);
      --warn: #ff9f0a;
      --warn-soft: rgba(255, 159, 10, 0.18);
      --danger: #ff453a;
      --danger-soft: rgba(255, 69, 58, 0.18);
      --fav: #ff375f;
      --fav-soft: rgba(255, 55, 95, 0.18);
    }
    html[data-platform="apple"][data-apple-mobile="true"][data-theme="dark"] {
      --bg: #000000;
    }

    /* Native OS Palettes: Windows 11 Fluent 2 / Mica */
    html[data-platform="windows"] {
      --font-sans: "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
      --bg: #f3f3f3;
      --surface: #f9f9f9;
      --surface-2: #ffffff;
      --surface-hover: rgba(0, 0, 0, 0.038);
      --border: rgba(0, 0, 0, 0.06);
      --border-strong: rgba(0, 0, 0, 0.16);
      --text: #1a1a1a;
      --text-muted: #5c5c5c;
      --text-subtle: #707070;
      --accent: #005fb8;
      --accent-hover: #0067c0;
      --accent-soft: rgba(0, 95, 184, 0.09);
      --radius: 8px;
    }
    html[data-platform="windows"][data-theme="dark"] {
      --bg: #202020;
      --surface: #272727;
      --surface-2: #2c2c2c;
      --surface-hover: rgba(255, 255, 255, 0.06);
      --border: rgba(255, 255, 255, 0.07);
      --border-strong: rgba(255, 255, 255, 0.14);
      --text: #ffffff;
      --text-muted: #cfcfcf;
      --text-subtle: #9a9a9a;
      --accent: #60cdff;
      --accent-hover: #77d4ff;
      --accent-soft: rgba(96, 205, 255, 0.13);
    }

    /* Native OS Palettes: Android Material 3 / Material You */
    html[data-platform="android"] {
      --font-sans: "Roboto", "Google Sans", system-ui, sans-serif;
      --bg: #f8f9ff;
      --surface: #f2f3fa;
      --surface-2: #ecedf4;
      --surface-hover: #e6e8ef;
      --border: #c4c6d0;
      --border-strong: #74777f;
      --text: #191c20;
      --text-muted: #44474e;
      --text-subtle: #5c6068;
      --accent: #365e9d;
      --accent-hover: #274d8a;
      --accent-soft: #d7e3ff;
      --radius: 16px;
    }
    html[data-platform="android"][data-theme="dark"] {
      --bg: #111318;
      --surface: #191c20;
      --surface-2: #1d2024;
      --surface-hover: #282a2f;
      --border: #44474f;
      --border-strong: #8e9099;
      --text: #e2e2e9;
      --text-muted: #c4c6d0;
      --text-subtle: #8e9099;
      --accent: #aac7ff;
      --accent-hover: #c5d9ff;
      --accent-soft: #284777;
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      height: 100%;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    button, input, select, textarea {
      font: inherit;
      color: inherit;
    }

    a { color: inherit; }

    .app-shell {
      display: flex;
      min-height: 100vh;
      min-height: 100dvh;
    }

    /* Sidebar */
    .sidebar {
      width: var(--sidebar-w);
      flex: 0 0 var(--sidebar-w);
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      height: 100vh;
      height: 100dvh;
      position: sticky;
      top: 0;
      z-index: 20;
    }

    .brand {
      height: var(--header-h);
      min-height: var(--header-h);
      padding: 0 16px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      gap: 11px;
      flex-shrink: 0;
    }
    .brand-logo {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      flex-shrink: 0;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }
    .brand-sub {
      font-size: 11.5px;
      color: var(--text-subtle);
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 1px;
    }
    .dot-pulse {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--success);
      display: inline-block;
    }
    .dot-pulse.off { background: var(--text-subtle); }

    .sidebar-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 12px 10px;
    }

    .nav-section-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-subtle);
      padding: 10px 10px 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .nav-item {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid transparent;
      background: transparent;
      cursor: pointer;
      text-align: left;
      transition: background 0.12s ease, border-color 0.12s ease;
      margin-bottom: 2px;
    }
    .nav-item:hover { background: var(--surface-hover); }
    .nav-item.active {
      background: var(--accent-soft);
      border-color: rgba(37, 99, 235, 0.22);
      color: var(--accent);
      font-weight: 600;
    }

    .nav-left {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
      flex: 1;
    }
    .nav-icon {
      width: 18px;
      text-align: center;
      flex-shrink: 0;
      font-size: 14px;
    }
    .search-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .nav-text {
      min-width: 0;
      flex: 1;
    }
    .nav-name {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 13.5px;
    }
    .nav-meta {
      font-size: 11px;
      color: var(--text-subtle);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 400;
    }

    .nav-right {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;
      flex-shrink: 0;
      min-width: 24px;
    }
    .badge-new {
      background: var(--accent);
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      padding: 0 7px;
      height: 20px;
      border-radius: 999px;
      min-width: 24px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-variant-numeric: tabular-nums;
    }
    .badge-count {
      font-size: 11.5px;
      color: var(--text-subtle);
      font-weight: 600;
      padding: 0 7px;
      height: 20px;
      min-width: 24px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-variant-numeric: tabular-nums;
    }
    .err-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--danger);
    }

    .search-row {
      position: relative;
      display: flex;
      align-items: center;
      margin-bottom: 2px;
    }
    .search-row .nav-item { margin-bottom: 0; padding-right: 54px; }
    .search-hover-actions {
      position: absolute;
      right: 6px;
      display: none;
      align-items: center;
      gap: 2px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 7px;
      padding: 2px;
      box-shadow: var(--shadow-sm);
    }
    .search-row:hover .search-hover-actions,
    .group-row:hover .search-hover-actions { display: flex; }
    .group-block { margin-bottom: 4px; }
    .group-row {
      position: relative;
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 2px;
    }
    .group-toggle {
      width: 22px;
      height: 22px;
      border: 1px solid var(--border);
      background: var(--surface-2);
      border-radius: 6px;
      font-weight: 700;
      font-size: 13px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      color: var(--text-muted);
    }
    .group-toggle:hover { background: var(--surface-hover); color: var(--text); border-color: var(--border-strong); }
    .group-header-btn {
      flex: 1;
      margin-bottom: 0;
      padding: 6px 52px 6px 8px;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .group-children {
      margin-left: 11px;
      padding-left: 10px;
      border-left: 1.5px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin-bottom: 4px;
    }
    .group-children.collapsed { display: none; }
    .group-child-row { position: relative; }
    .group-child-row::before {
      content: "";
      position: absolute;
      left: -10px;
      top: 50%;
      width: 9px;
      height: 1.5px;
      background: var(--border);
      pointer-events: none;
    }
    .group-child-row .nav-item { padding: 6px 50px 6px 8px; }
    .icon-btn-xs {
      width: 24px;
      height: 22px;
      border: none;
      background: transparent;
      border-radius: 5px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      color: var(--text-muted);
    }
    .icon-btn-xs:hover { background: var(--surface-hover); color: var(--text); }

    .btn-new-search {
      border: none;
      background: var(--accent);
      color: #fff;
      font-size: 11.5px;
      font-weight: 600;
      padding: 3px 9px;
      border-radius: 7px;
      cursor: pointer;
    }
    .btn-new-search:hover { background: var(--accent-hover); }
    .btn-new-group {
      border: 1px solid var(--border-strong);
      background: var(--surface-2);
      color: var(--text);
      font-size: 11.5px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 7px;
      cursor: pointer;
    }
    .btn-new-group:hover { background: var(--surface-hover); border-color: var(--accent); color: var(--accent); }

    .search-row[draggable="true"] { cursor: grab; }
    .search-row.dragging { opacity: 0.45; cursor: grabbing; }
    .drag-grip {
      color: var(--text-subtle);
      font-size: 11px;
      letter-spacing: -1px;
      margin-right: 2px;
      opacity: 0.5;
      user-select: none;
      flex-shrink: 0;
    }
    .search-row:hover .drag-grip { opacity: 1; }
    .group-block.drop-target {
      background: var(--accent-soft);
      outline: 1.5px dashed var(--accent);
      border-radius: 9px;
    }
    .group-empty-hint {
      font-size: 11.5px;
      color: var(--text-subtle);
      padding: 6px 8px;
      border: 1px dashed var(--border);
      border-radius: 7px;
      margin: 2px 0;
      text-align: center;
    }
    .ungroup-dropzone {
      display: none;
      margin-top: 8px;
      padding: 8px 10px;
      border: 1.5px dashed var(--border-strong);
      border-radius: 9px;
      font-size: 12px;
      color: var(--text-muted);
      text-align: center;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .ungroup-dropzone.visible { display: block; }
    .ungroup-dropzone.drop-target {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }

    .sidebar-footer {
      padding: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 13px;
      border-radius: 9px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      transition: background 0.12s ease, border-color 0.12s ease, opacity 0.12s ease;
      text-decoration: none;
    }
    .btn:hover:not(:disabled) { background: var(--surface-hover); border-color: var(--border-strong); }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #ffffff;
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }
    .btn-danger {
      background: var(--danger-soft);
      border-color: transparent;
      color: var(--danger);
    }
    .btn-sm { padding: 6px 10px; font-size: 12.5px; border-radius: 8px; }

    .footer-row {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 6px;
    }

    .progress-wrap {
      display: none;
      flex-direction: column;
      gap: 4px;
      font-size: 11.5px;
      color: var(--text-muted);
    }
    .progress-wrap.active { display: flex; }
    .progress-track {
      height: 6px;
      border-radius: 999px;
      background: var(--surface-hover);
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      width: 0%;
      background: var(--accent);
      transition: width 0.2s ease;
    }

    /* Main Content */
    .main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }

    .topbar {
      position: sticky;
      top: 0;
      z-index: 15;
      background: transparent;
      border-bottom: none;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 0;
    }

    .topbar-row {
      height: var(--header-h);
      min-height: var(--header-h);
      padding: 0 24px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: nowrap;
      flex-shrink: 0;
    }

    .view-heading {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex-wrap: nowrap;
      overflow: hidden;
    }
    .view-title {
      font-size: 20px;
      font-weight: 700;
      margin: 0;
      letter-spacing: -0.02em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 12px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      color: var(--text-muted);
      flex-shrink: 0;
      white-space: nowrap;
    }

    .topbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .controls-row {
      height: var(--subbar-h);
      min-height: var(--subbar-h);
      padding: 0 24px;
      background: var(--surface-2);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: nowrap;
      flex-shrink: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .controls-row::-webkit-scrollbar { display: none; }
    .controls-row .input,
    .controls-row .select,
    .controls-row .btn-sm {
      height: 32px;
      padding-top: 0;
      padding-bottom: 0;
    }
    .controls-row .tabs {
      height: 34px;
      align-items: center;
    }
    .controls-row .tab-btn {
      height: 26px;
      padding: 0 12px;
      display: inline-flex;
      align-items: center;
    }

    .tabs {
      display: inline-flex;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 3px;
      gap: 2px;
    }
    .tab-btn {
      border: none;
      background: transparent;
      padding: 5px 12px;
      border-radius: 7px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--text-muted);
      cursor: pointer;
    }
    .tab-btn.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: var(--shadow-sm);
    }

    .filters-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: nowrap;
      margin-left: auto;
    }
    .input, .select {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 13px;
      outline: none;
    }
    .input:focus, .select:focus {
      border-color: var(--accent);
      background: var(--surface);
    }
    .filter-search { width: 220px; }
    .filter-price { width: 105px; }

    /* Content Area */
    .content {
      padding: 20px 24px calc(40px + env(safe-area-inset-bottom));
      flex: 1;
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
      gap: 16px;
    }
    .grid.list-mode {
      grid-template-columns: 1fr;
      gap: 10px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: var(--shadow-sm);
      transition: transform 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease;
      cursor: pointer;
    }
    .card:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
      border-color: var(--border-strong);
    }
    .card.is-new-card {
      border-color: rgba(37, 99, 235, 0.45);
    }

    .grid.list-mode .card {
      flex-direction: row;
      align-items: stretch;
    }
    .grid.list-mode .card-img-wrap {
      width: 170px;
      flex: 0 0 170px;
      aspect-ratio: auto;
      height: 132px;
    }
    .grid.list-mode .card-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .card-img-wrap {
      position: relative;
      aspect-ratio: 4 / 3;
      background: var(--surface-2);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .grid.list-mode .card-img-wrap {
      border-bottom: none;
      border-right: 1px solid var(--border);
    }
    .card-img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      padding: 6px;
    }

    .card-badges-tl {
      position: absolute;
      top: 8px;
      left: 8px;
      display: flex;
      gap: 5px;
      flex-wrap: wrap;
    }
    .tag {
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 6px;
      backdrop-filter: blur(6px);
    }
    .tag-new { background: var(--accent); color: #fff; }
    .tag-kind { background: rgba(0, 0, 0, 0.72); color: #fff; }
    .tag-down { background: var(--success-soft); color: var(--success); border: 1px solid rgba(22,163,74,0.25); }
    .tag-up { background: var(--warn-soft); color: var(--warn); border: 1px solid rgba(217,119,6,0.25); }

    .card-actions-tr {
      position: absolute;
      top: 8px;
      right: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
      z-index: 2;
    }
    .fav-btn,
    .hide-btn {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 1px solid var(--border);
      background: rgba(255, 255, 255, 0.92);
      color: #64748b;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 15px;
      transition: transform 0.12s ease, color 0.12s ease, background 0.12s ease, border-color 0.12s ease;
    }
    html[data-theme="dark"] .fav-btn,
    html[data-theme="dark"] .hide-btn {
      background: rgba(28, 28, 30, 0.86);
      color: #a1a1a6;
    }
    .fav-btn:hover,
    .hide-btn:hover { transform: scale(1.08); }
    .hide-btn:hover {
      color: var(--danger);
      border-color: rgba(220, 38, 38, 0.35);
    }
    .hide-btn.restore:hover {
      color: var(--success);
      border-color: rgba(22, 163, 74, 0.35);
    }
    .fav-btn.active {
      color: var(--fav);
      border-color: rgba(225, 29, 72, 0.35);
      background: var(--fav-soft);
    }

    .card-body {
      padding: 12px 13px 13px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 1;
    }

    .card-title {
      font-size: 13.5px;
      font-weight: 600;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      min-height: 37px;
    }

    .card-price-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
    }
    .price-main {
      font-size: 17px;
      font-weight: 800;
      color: var(--accent);
      letter-spacing: -0.02em;
    }
    .price-prev {
      font-size: 12px;
      color: var(--text-subtle);
      text-decoration: line-through;
    }
    .budget-pill {
      font-size: 10.5px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--success-soft);
      color: var(--success);
      margin-left: auto;
      white-space: nowrap;
    }
    .budget-pill.over {
      background: var(--danger-soft);
      color: var(--danger);
    }

    .card-meta {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      color: var(--text-muted);
    }
    .meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .urgency-chip {
      font-size: 11px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      white-space: nowrap;
    }
    .urgency-chip.soon { background: var(--warn-soft); color: var(--warn); border-color: transparent; }
    .urgency-chip.ended { background: var(--surface-hover); color: var(--text-subtle); }

    .card-footer {
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .match-chips {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      min-width: 0;
    }
    .match-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 5px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      max-width: 115px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .open-lot-link {
      font-size: 12px;
      font-weight: 700;
      color: var(--accent);
      text-decoration: none;
      white-space: nowrap;
      padding: 3px 6px;
      border-radius: 6px;
    }
    .open-lot-link:hover { background: var(--accent-soft); }

    /* Empty State */
    .empty-box {
      max-width: 520px;
      margin: 48px auto;
      background: var(--surface);
      border: 1px dashed var(--border-strong);
      border-radius: 16px;
      padding: 36px 28px;
      text-align: center;
    }
    .empty-box h2 { margin: 0 0 8px; font-size: 18px; }
    .empty-box p { margin: 0 0 18px; color: var(--text-muted); }

    /* Modals */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.55);
      backdrop-filter: blur(3px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 50;
    }
    .modal-backdrop.open { display: flex; }

    .modal {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      box-shadow: var(--shadow-lg);
      width: 100%;
      max-width: 560px;
      max-height: 90vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .modal.modal-lg { max-width: 860px; }

    .modal-header {
      padding: 16px 20px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .modal-title { font-size: 17px; font-weight: 700; margin: 0; }
    .modal-close {
      border: none;
      background: transparent;
      font-size: 20px;
      cursor: pointer;
      color: var(--text-subtle);
      width: 30px;
      height: 30px;
      border-radius: 8px;
    }
    .modal-close:hover { background: var(--surface-hover); color: var(--text); }

    .modal-body {
      padding: 18px 20px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .modal-footer {
      padding: 14px 20px;
      border-top: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .form-field { display: flex; flex-direction: column; gap: 5px; }
    .form-field.full { grid-column: 1 / -1; }
    .form-field label {
      font-size: 12px;
      font-weight: 700;
      color: var(--text-muted);
    }
    .form-hint {
      font-size: 11.5px;
      color: var(--text-subtle);
    }

    .swatches {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .swatch {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
    }
    .swatch.selected {
      outline: 2px solid var(--text);
      outline-offset: 2px;
    }

    /* Item Detail Lightbox */
    .detail-layout {
      display: grid;
      grid-template-columns: 1.05fr 1fr;
      gap: 20px;
    }
    .detail-img-box {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      min-height: 320px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .detail-img-box img {
      max-width: 100%;
      max-height: 440px;
      object-fit: contain;
    }
    .detail-info {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .detail-kv {
      display: grid;
      grid-template-columns: 110px 1fr;
      gap: 6px 10px;
      font-size: 13px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
    }
    .detail-k { color: var(--text-subtle); font-weight: 600; }

    /* Table */
    .log-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    .log-table th, .log-table td {
      padding: 8px 10px;
      border-bottom: 1px solid var(--border);
      text-align: left;
    }
    .log-table th { color: var(--text-subtle); font-weight: 700; }

    /* Toast */
    .toast-wrap {
      position: fixed;
      right: calc(16px + env(safe-area-inset-right));
      bottom: calc(20px + env(safe-area-inset-bottom));
      z-index: 80;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .toast-wrap:empty { display: none; }
    .toast {
      background: #1c1c1e;
      color: #fff;
      border: 1px solid rgba(255, 255, 255, 0.12);
      padding: 10px 14px;
      border-radius: 12px;
      font-size: 13px;
      font-weight: 500;
      box-shadow: var(--shadow-md);
      max-width: min(340px, calc(100vw - 32px));
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .toast-undo {
      margin-left: auto;
      border: 1px solid rgba(255, 255, 255, 0.3);
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .toast-undo:hover { background: rgba(255, 255, 255, 0.24); }
    .toast.error { background: #b91c1c; }

    .modal-nav {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: auto;
      margin-right: 4px;
    }
    .modal-counter {
      font-size: 12px;
      color: var(--text-subtle);
      min-width: 44px;
      text-align: center;
    }
    .badge-drop {
      font-size: 11.5px;
      font-weight: 600;
      padding: 0 7px;
      height: 20px;
      min-width: 24px;
      border-radius: 999px;
      background: transparent;
      color: var(--text-subtle);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-variant-numeric: tabular-nums;
    }
    .badge-drop.has-drops {
      background: var(--success-soft);
      color: var(--success);
      font-weight: 700;
    }

    /* Platform Component Overrides */
    html[data-platform="apple"] body,
    html[data-platform="apple"][data-theme="dark"] body {
      background: var(--bg);
    }
    html[data-platform="apple"] .sidebar,
    html[data-platform="apple"] .topbar-row,
    html[data-platform="apple"] .controls-row,
    html[data-platform="apple"] .card,
    html[data-platform="apple"] .modal,
    html[data-platform="apple"] .tabs,
    html[data-platform="apple"] .fav-btn,
    html[data-platform="apple"] .hide-btn,
    html[data-platform="apple"] .toast {
      backdrop-filter: saturate(180%) blur(24px);
      -webkit-backdrop-filter: saturate(180%) blur(24px);
    }
    html[data-platform="apple"] .sidebar,
    html[data-platform="apple"] .card,
    html[data-platform="apple"] .modal {
      box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.85), var(--shadow-sm);
    }
    html[data-platform="apple"][data-theme="dark"] .sidebar,
    html[data-platform="apple"][data-theme="dark"] .card,
    html[data-platform="apple"][data-theme="dark"] .modal {
      box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.16), var(--shadow-sm);
    }
    html[data-platform="apple"] .modal { border-radius: 22px; }
    html[data-platform="apple"] .btn-primary,
    html[data-platform="apple"] .tabs,
    html[data-platform="apple"] .tab-btn,
    html[data-platform="apple"] .pill { border-radius: 999px; }
    html[data-platform="apple"] .btn,
    html[data-platform="apple"] .nav-item { border-radius: 10px; }
    html[data-platform="apple"] .nav-item.active {
      background: rgba(0, 0, 0, 0.065);
      border-color: transparent;
      color: var(--accent);
    }
    html[data-platform="apple"][data-theme="dark"] .nav-item.active {
      background: rgba(255, 255, 255, 0.12);
      border-color: transparent;
      color: var(--accent);
    }
    html[data-platform="apple"] .account-switcher {
      background: transparent;
    }
    html[data-platform="apple"] .controls-row {
      background: var(--surface);
    }

    html[data-platform="windows"] .btn,
    html[data-platform="windows"] .nav-item,
    html[data-platform="windows"] .input,
    html[data-platform="windows"] .select,
    html[data-platform="windows"] .account-tab,
    html[data-platform="windows"] .tab-btn { border-radius: 4px; }
    html[data-platform="windows"] .card,
    html[data-platform="windows"] .modal { border-radius: 8px; }
    html[data-platform="windows"] .card { background: var(--surface-2); }
    html[data-platform="windows"] .nav-item { position: relative; }
    html[data-platform="windows"] .nav-item.active {
      background: var(--surface-hover);
      border-color: transparent;
      color: var(--text);
    }
    html[data-platform="windows"] .nav-item.active::before {
      content: "";
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 16px;
      border-radius: 999px;
      background: var(--accent);
    }
    html[data-platform="windows"] .input:focus,
    html[data-platform="windows"] .select:focus {
      border-bottom: 2px solid var(--accent);
    }
    html[data-platform="windows"][data-theme="dark"] .btn-primary { color: #000000; }

    html[data-platform="android"] .nav-item,
    html[data-platform="android"] .btn,
    html[data-platform="android"] .tabs,
    html[data-platform="android"] .tab-btn,
    html[data-platform="android"] .account-tab,
    html[data-platform="android"] .pill { border-radius: 999px; }
    html[data-platform="android"] .card {
      background: var(--surface);
      box-shadow: none;
    }
    html[data-platform="android"] .modal { border-radius: 28px; }
    html[data-platform="android"] .nav-item.active {
      background: var(--accent-soft);
      border-color: transparent;
      color: #001b3e;
    }
    html[data-platform="android"][data-theme="dark"] .nav-item.active {
      color: #d7e3ff;
    }
    html[data-platform="android"][data-theme="dark"] .btn-primary { color: #002f65; }

    /* Account Switcher & Viewing Banner */
    .account-switcher {
      height: var(--subbar-h);
      min-height: var(--subbar-h);
      padding: 0 10px;
      border-bottom: 1px solid var(--border);
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
      background: var(--surface-2);
    }
    .account-tab {
      height: 34px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--text-muted);
      border-radius: 8px;
      padding: 0 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 0;
      user-select: none;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }
    .account-tab:hover { background: var(--surface-hover); color: var(--text); }
    .account-tab.active {
      background: var(--surface);
      border-color: var(--border);
      color: var(--accent);
      box-shadow: var(--shadow-sm);
    }
    .account-tab-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .account-you-tag {
      font-size: 9.5px;
      font-weight: 700;
      opacity: 0.72;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .account-badge {
      font-size: 10.5px;
      font-weight: 700;
      padding: 0 5px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .account-edit-btn {
      border: none;
      background: transparent;
      color: inherit;
      opacity: 0.55;
      padding: 2px 3px;
      border-radius: 5px;
      font-size: 11px;
      line-height: 1;
      cursor: pointer;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: opacity 0.12s ease, background 0.12s ease;
    }
    .account-edit-btn:hover {
      opacity: 1;
      background: var(--surface-hover);
    }
    html[data-platform="android"] .account-tab { border-radius: 999px; }
    html[data-platform="windows"] .account-tab { border-radius: 6px; }

    .viewing-banner {
      margin: 14px 24px 0;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--accent-soft);
      border: 1px solid rgba(37, 99, 235, 0.24);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 13px;
    }
    .viewing-banner.unlocked {
      background: var(--warn-soft);
      border-color: rgba(217, 119, 6, 0.3);
    }
    .viewing-banner-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .fav-btn.viewer-saved {
      color: var(--fav);
      border-color: rgba(225, 29, 72, 0.4);
      background: var(--fav-soft);
    }

    /* Mobile / Narrow Window & Touch Fallbacks */
    .mobile-menu-btn { display: none; }
    .sidebar-backdrop { display: none; }
    @media (hover: none) {
      .search-row:hover .search-hover-actions,
      .group-row:hover .search-hover-actions { display: none; }
      .search-row .nav-item { padding-right: 48px; }
      .group-row .search-hover-actions,
      .search-row .nav-item.active + .search-hover-actions {
        display: flex;
      }
      .fav-btn, .hide-btn {
        width: 36px;
        height: 36px;
      }
    }
    @media (max-width: 900px) {
      .sidebar {
        position: fixed;
        top: 0;
        left: 0;
        width: min(86vw, 310px);
        transform: translateX(-105%);
        transition: transform 0.22s ease;
        z-index: 40;
      }
      .sidebar.open {
        transform: translateX(0);
        box-shadow: var(--shadow-lg);
      }
      .sidebar-backdrop.open {
        display: block;
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.45);
        z-index: 35;
      }
      .mobile-menu-btn { display: inline-flex; }
      .topbar-row { height: auto; min-height: 54px; padding: 8px 12px; gap: 8px; flex-wrap: wrap; }
      .view-title { font-size: 17px; }
      .controls-row { height: auto; min-height: 0; padding: 8px 12px; gap: 8px; flex-wrap: wrap; }
      .controls-row .filters-bar {
        width: 100%;
        margin-left: 0;
        flex-wrap: wrap;
        gap: 6px;
      }
      .filter-search { flex: 1 1 170px; width: auto; min-width: 0; }
      .filter-price { width: 92px; }
      .input, .select, textarea { font-size: 16px; }
      .viewing-banner { margin: 10px 12px 0; }
      .detail-layout { grid-template-columns: 1fr; }
      .form-grid { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .content { padding: 12px 12px calc(28px + env(safe-area-inset-bottom)); }
      .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
      .card-body { padding: 9px 10px 10px; gap: 6px; }
      .card-title { font-size: 12.5px; min-height: 34px; }
      .grid.list-mode .card-img-wrap { width: 112px; flex: 0 0 112px; height: 106px; }
      .modal-backdrop { padding: 0; align-items: flex-end; }
      .modal {
        width: 100%;
        max-width: 100% !important;
        max-height: 92dvh;
        border-radius: 22px 22px 0 0 !important;
        padding-bottom: env(safe-area-inset-bottom);
      }
    }
    @media (max-width: 360px) {
      .grid { grid-template-columns: 1fr; }
    }

    /* iOS Safari & PWA Dynamic Island / Safe-Area Integration (iOS-only) */
    html[data-apple-mobile="true"],
    html[data-apple-mobile="true"] body {
      height: auto;
      min-height: 100%;
      min-height: 100lvh;
      background: var(--bg);
      -webkit-tap-highlight-color: transparent;
    }
    html[data-apple-mobile="true"] .app-shell {
      min-height: 100lvh;
    }
    html[data-apple-mobile="true"] .topbar {
      z-index: 25;
      padding-top: calc(env(safe-area-inset-top, 0px) + 6px);
      background: transparent;
      border-bottom: 0.5px solid transparent;
      transition: background-color 0.2s ease, border-color 0.2s ease, backdrop-filter 0.2s ease;
    }
    @media (display-mode: standalone) {
      html[data-apple-mobile="true"] .topbar {
        padding-top: calc(env(safe-area-inset-top, 0px) + 20px);
        padding-bottom: 4px;
      }
      html[data-apple-mobile="true"] .sidebar {
        padding-top: calc(env(safe-area-inset-top, 0px) + 20px);
      }
    }
    html[data-apple-mobile="true"].pwa-standalone .topbar {
      padding-top: calc(env(safe-area-inset-top, 0px) + 20px);
      padding-bottom: 4px;
    }
    html[data-apple-mobile="true"] .topbar.scrolled {
      background: rgba(249, 249, 251, 0.78);
      backdrop-filter: saturate(180%) blur(24px);
      -webkit-backdrop-filter: saturate(180%) blur(24px);
      border-bottom-color: var(--border);
    }
    html[data-apple-mobile="true"][data-theme="dark"] .topbar.scrolled {
      background: rgba(24, 24, 28, 0.80);
    }
    html[data-apple-mobile="true"] .topbar-row,
    html[data-apple-mobile="true"] .controls-row {
      background: transparent;
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
      padding-left: max(12px, env(safe-area-inset-left, 0px));
      padding-right: max(12px, env(safe-area-inset-right, 0px));
    }
    html[data-apple-mobile="true"] .topbar-row {
      border-bottom: none;
    }
    html[data-apple-mobile="true"] .controls-row {
      border-bottom: 1px solid var(--border);
    }
    html[data-apple-mobile="true"] .content {
      padding-left: max(12px, env(safe-area-inset-left, 0px));
      padding-right: max(12px, env(safe-area-inset-right, 0px));
      padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));
    }
    html[data-apple-mobile="true"] .viewing-banner {
      margin-left: max(12px, env(safe-area-inset-left, 0px));
      margin-right: max(12px, env(safe-area-inset-right, 0px));
    }
    html[data-apple-mobile="true"] .sidebar {
      padding-top: env(safe-area-inset-top, 0px);
      padding-left: env(safe-area-inset-left, 0px);
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }
    html[data-apple-mobile="true"].pwa-standalone .sidebar {
      padding-top: calc(env(safe-area-inset-top, 0px) + 20px);
    }
    html[data-apple-mobile="true"] .sidebar .brand {
      min-height: 54px;
      height: 54px;
    }
    @media (max-width: 900px) {
      html[data-apple-mobile="true"] .sidebar {
        display: none;
        height: auto;
        bottom: 0;
        transform: none;
      }
      html[data-apple-mobile="true"] .sidebar.open {
        display: flex;
        box-shadow: var(--shadow-lg);
      }
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <!-- Sidebar -->
    <aside class="sidebar" id="sidebar">
      <div class="brand">
        <img src="/favicon.svg" class="brand-logo" alt="Radar" />
        <div>
          <div class="brand-title">LeilõesBR Radar</div>
          <div class="brand-sub">
            <span class="dot-pulse" id="autoDot"></span>
            <span id="autoStatusText">Auto sync</span>
          </div>
        </div>
      </div>

      <div class="account-switcher" id="accountSwitcher" style="display:none"></div>

      <div class="sidebar-scroll">
        <div class="nav-section-label">Overview</div>
        <button class="nav-item active" data-view="new" onclick="selectView('new')">
          <span class="nav-left"><span class="nav-icon">✨</span><span class="nav-text"><span class="nav-name">New Arrivals</span></span></span>
          <span class="nav-right"><span class="badge-new" id="cntNew" style="display:none">0</span></span>
        </button>
        <button class="nav-item" data-view="favorites" onclick="selectView('favorites')">
          <span class="nav-left"><span class="nav-icon">❤️</span><span class="nav-text"><span class="nav-name">Favorites</span></span></span>
          <span class="nav-right"><span class="badge-count" id="cntFav">0</span></span>
        </button>
        <button class="nav-item" data-view="ending" onclick="selectView('ending')">
          <span class="nav-left"><span class="nav-icon">⏳</span><span class="nav-text"><span class="nav-name">Ending Soon (48h)</span></span></span>
          <span class="nav-right"><span class="badge-count" id="cntEnding">0</span></span>
        </button>
        <button class="nav-item" data-view="price_drops" onclick="selectView('price_drops')">
          <span class="nav-left"><span class="nav-icon">📉</span><span class="nav-text"><span class="nav-name">Price Drops</span></span></span>
          <span class="nav-right"><span class="badge-drop" id="cntDrops">0</span></span>
        </button>
        <button class="nav-item" data-view="all" onclick="selectView('all')">
          <span class="nav-left"><span class="nav-icon">📦</span><span class="nav-text"><span class="nav-name">All Tracked</span></span></span>
          <span class="nav-right"><span class="badge-count" id="cntAll">0</span></span>
        </button>
        <button class="nav-item" data-view="hidden" onclick="selectView('hidden')">
          <span class="nav-left"><span class="nav-icon">🙈</span><span class="nav-text"><span class="nav-name">Hidden</span></span></span>
          <span class="nav-right"><span class="badge-count" id="cntHidden">0</span></span>
        </button>

        <div class="nav-section-label" style="margin-top:10px;">
          <span>Saved Searches</span>
          <div id="savedSearchCtas" style="display:flex;gap:4px;">
            <button class="btn-new-group" onclick="openGroupModal()" title="Create a new group">+ Group</button>
            <button class="btn-new-search" onclick="openSearchModal()" title="Create a new saved search">+ New</button>
          </div>
        </div>
        <div id="savedSearchesList"></div>
        <div id="ungroupDropzone" class="ungroup-dropzone" ondragover="onUngroupDragOver(event)" ondragleave="onUngroupDragLeave(event)" ondrop="onUngroupDrop(event)">
          Drop here to remove from group
        </div>
      </div>

      <div class="sidebar-footer">
        <div class="progress-wrap" id="refreshProgressWrap">
          <div id="refreshProgressLabel">Refreshing...</div>
          <div class="progress-track"><div class="progress-fill" id="refreshProgressFill"></div></div>
        </div>
        <button class="btn btn-primary" id="refreshAllBtn" onclick="refreshAllSearches()">
          ↻ Refresh All
        </button>
        <div class="footer-row">
          <button class="btn btn-sm" onclick="openLogsModal()">📋 Log</button>
          <button class="btn btn-sm" onclick="openSettingsModal()">⚙ Settings</button>
          <button class="btn btn-sm" id="themeBtn" onclick="toggleTheme()" title="Toggle Light/Dark">🌓</button>
        </div>
      </div>
    </aside>
    <div class="sidebar-backdrop" id="sidebarBackdrop" onclick="closeSidebar()"></div>

    <!-- Main Panel -->
    <main class="main">
      <header class="topbar">
        <div class="topbar-row">
          <div class="view-heading">
            <button class="btn btn-sm mobile-menu-btn" onclick="toggleSidebar()">☰</button>
            <h1 class="view-title" id="viewTitle">New Arrivals</h1>
            <span class="pill" id="metaSyncPill" style="display:none"></span>
            <span class="pill" id="metaTotalPill" style="display:none"></span>
            <span class="pill" id="metaFilterPill" style="display:none"></span>
          </div>
          <div class="topbar-actions">
            <button class="btn btn-sm" id="cloneSearchBtn" style="display:none" onclick="cloneCurrentSearch()">⊕ Copy to My Searches</button>
            <button class="btn btn-sm" id="exportFavBtn" style="display:none" onclick="exportFavoritesCsv()">⬇ Export CSV</button>
            <button class="btn btn-sm" id="refreshCurrentBtn" style="display:none" onclick="refreshCurrentSearch()">↻ Refresh Search</button>
            <button class="btn btn-sm" id="markSeenBtn" style="display:none" onclick="markCurrentSeen()">✓ Mark All Seen</button>
            <button class="btn btn-sm" id="editSearchBtn" style="display:none" onclick="editCurrentSearch()">✎ Edit</button>
          </div>
        </div>

        <div class="controls-row">
          <div class="tabs" id="searchTabs" style="display:none">
            <button class="tab-btn active" data-tab="new" onclick="setSearchTab('new')">New (<span id="tabNewCnt">0</span>)</button>
            <button class="tab-btn" data-tab="active" onclick="setSearchTab('active')">All Active (<span id="tabActiveCnt">0</span>)</button>
            <button class="tab-btn" data-tab="ended" onclick="setSearchTab('ended')">Ended (<span id="tabEndedCnt">0</span>)</button>
            <button class="tab-btn" data-tab="hidden" onclick="setSearchTab('hidden')">Hidden (<span id="tabHiddenCnt">0</span>)</button>
          </div>

          <div class="filters-bar">
            <input type="search" id="filterQuery" class="input filter-search" placeholder="Filter results (press /)..." oninput="debouncedLoadItems()" />
            <input type="number" id="filterMaxPrice" min="0" class="input filter-price" placeholder="Max R$" title="Maximum price in BRL" oninput="debouncedLoadItems()" />
            <select id="filterUf" class="select" onchange="loadItems()">
              <option value="*">All States (UF)</option>
              <option value="SP">SP</option><option value="RJ">RJ</option><option value="MG">MG</option>
              <option value="RS">RS</option><option value="PR">PR</option><option value="SC">SC</option>
              <option value="BA">BA</option><option value="DF">DF</option><option value="GO">GO</option>
              <option value="PE">PE</option><option value="CE">CE</option><option value="ES">ES</option>
            </select>
            <select id="filterSort" class="select" onchange="loadItems()">
              <option value="newest">Newest First</option>
              <option value="auction_soon">Auction Soonest</option>
              <option value="price_asc">Lowest Price</option>
              <option value="price_desc">Highest Price</option>
              <option value="price_changed">Price Changed</option>
            </select>
            <button class="btn btn-sm" id="layoutToggleBtn" onclick="toggleLayout()" title="Toggle Grid / List">⊞ Grid</button>
          </div>
        </div>
      </header>

      <div class="viewing-banner" id="viewingBanner" style="display:none"></div>

      <section class="content" id="contentArea">
        <div class="empty-box"><h2>Loading...</h2></div>
      </section>
    </main>
  </div>

  <!-- Add/Edit Saved Search Modal -->
  <div class="modal-backdrop" id="searchModal">
    <div class="modal">
      <div class="modal-header">
        <h2 class="modal-title" id="searchModalTitle">New Saved Search</h2>
        <button class="modal-close" onclick="closeModal('searchModal')">&times;</button>
      </div>
      <form onsubmit="saveSearchForm(event)">
        <div class="modal-body">
          <input type="hidden" id="sfId" />
          <div class="form-grid">
            <div class="form-field full">
              <label for="sfKeyword">Search Keyword *</label>
              <input id="sfKeyword" class="input" required placeholder="e.g. relogio omega, prata 925, quadro, porcelana" />
              <span class="form-hint">Exact search phrase sent to LeilõesBR</span>
            </div>
            <div class="form-field full">
              <label for="sfName">Display Name</label>
              <input id="sfName" class="input" placeholder="Optional label (defaults to keyword)" />
            </div>
            <div class="form-field full">
              <label for="sfGroup">Group (optional)</label>
              <input id="sfGroup" list="sfGroupList" class="input" maxlength="60" placeholder="e.g. BANDS, GAMES (leave blank for top-level)" />
              <datalist id="sfGroupList"></datalist>
            </div>
            <div class="form-field full">
              <label for="sfExclude">Exclude Words (comma-separated)</label>
              <input id="sfExclude" class="input" placeholder="e.g. sucata, replica, quebrado, caixa vazia" />
            </div>
            <div class="form-field">
              <label for="sfUf">State (UF)</label>
              <select id="sfUf" class="select">
                <option value="*">All Brazil (*)</option>
                <option value="SP">SP</option><option value="RJ">RJ</option><option value="MG">MG</option>
                <option value="RS">RS</option><option value="PR">PR</option><option value="SC">SC</option>
                <option value="BA">BA</option><option value="DF">DF</option><option value="GO">GO</option>
                <option value="PE">PE</option><option value="CE">CE</option><option value="ES">ES</option>
                <option value="AM">AM</option><option value="PA">PA</option><option value="PB">PB</option>
                <option value="RN">RN</option><option value="AL">AL</option><option value="SE">SE</option>
                <option value="MT">MT</option><option value="MS">MS</option><option value="MA">MA</option>
                <option value="PI">PI</option><option value="RO">RO</option><option value="TO">TO</option>
                <option value="AC">AC</option><option value="AP">AP</option><option value="RR">RR</option>
              </select>
            </div>
            <div class="form-field">
              <label for="sfSource">Auction Mode</label>
              <select id="sfSource" class="select">
                <option value="andamento">Ongoing Auctions</option>
                <option value="pos">Post-Auction Sales (Pós-Pregão)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="sfMinPrice">Min Price (R$)</label>
              <input id="sfMinPrice" type="number" min="0" class="input" placeholder="Any" />
            </div>
            <div class="form-field">
              <label for="sfMaxPrice">Max Price (R$)</label>
              <input id="sfMaxPrice" type="number" min="0" class="input" placeholder="Any" />
            </div>
            <div class="form-field">
              <label for="sfSortMode">Remote Order</label>
              <select id="sfSortMode" class="select">
                <option value="1">Most Recent (Mais recentes)</option>
                <option value="10">Latest Publications</option>
              </select>
            </div>
            <div class="form-field">
              <label>Auto-sync</label>
              <label style="display:flex;align-items:center;gap:8px;font-weight:500;padding-top:6px;">
                <input type="checkbox" id="sfEnabled" checked /> Enabled in background
              </label>
            </div>
            <div class="form-field full">
              <label>Color Tag</label>
              <div class="swatches" id="sfSwatches"></div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-danger" id="sfDeleteBtn" style="margin-right:auto;display:none" onclick="deleteSearchFromModal()">Delete</button>
          <button type="button" class="btn" onclick="closeModal('searchModal')">Cancel</button>
          <button type="submit" class="btn btn-primary" id="sfSubmitBtn">Save &amp; Scan Now</button>
        </div>
      </form>
    </div>
  </div>

  <!-- New Group Modal -->
  <div class="modal-backdrop" id="groupModal">
    <div class="modal" style="max-width:420px;">
      <div class="modal-header">
        <h2 class="modal-title">New Group</h2>
        <button class="modal-close" onclick="closeModal('groupModal')">&times;</button>
      </div>
      <form onsubmit="saveGroupForm(event)">
        <div class="modal-body">
          <div class="form-field">
            <label for="gfName">Group Name *</label>
            <input id="gfName" class="input" maxlength="60" required placeholder="e.g. BANDS, GAMES, COINS" />
            <span class="form-hint">Drag saved searches into this group afterwards, or assign via Edit.</span>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" onclick="closeModal('groupModal')">Cancel</button>
          <button type="submit" class="btn btn-primary" id="gfSubmitBtn">Create Group</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Item Detail Modal -->
  <div class="modal-backdrop" id="itemModal">
    <div class="modal modal-lg">
      <div class="modal-header">
        <h2 class="modal-title" id="imHeaderTitle">Lot Details</h2>
        <div class="modal-nav">
          <button type="button" class="btn btn-sm" id="imPrevBtn" onclick="stepItemModal(-1)" title="Previous lot (←)">← Prev</button>
          <span class="modal-counter" id="imCounter">1 / 1</span>
          <button type="button" class="btn btn-sm" id="imNextBtn" onclick="stepItemModal(1)" title="Next lot (→)">Next →</button>
        </div>
        <button class="modal-close" onclick="closeModal('itemModal')">&times;</button>
      </div>
      <div class="modal-body" id="imBody"></div>
    </div>
  </div>

  <!-- Settings Modal -->
  <div class="modal-backdrop" id="settingsModal">
    <div class="modal">
      <div class="modal-header">
        <h2 class="modal-title">Settings</h2>
        <button class="modal-close" onclick="closeModal('settingsModal')">&times;</button>
      </div>
      <form onsubmit="saveSettingsForm(event)">
        <div class="modal-body">
          <div class="form-grid">
            <div class="form-field full">
              <label for="stDisplayName">My Display Name</label>
              <input id="stDisplayName" class="input" maxlength="32" placeholder="Optional nickname shown in account switcher" />
              <span class="form-hint">Shared with all users in the account switcher &amp; page headers.</span>
            </div>
            <div class="form-field full">
              <label style="display:flex;align-items:center;gap:8px;font-weight:600;">
                <input type="checkbox" id="stAutoEnabled" /> Enable Automatic Background Refresh (Cloudflare Cron)
              </label>
              <span class="form-hint">Runs automatically even when your laptop is off.</span>
            </div>
            <div class="form-field">
              <label for="stInterval">Refresh Every</label>
              <select id="stInterval" class="select">
                <option value="1">Every 1 hour</option>
                <option value="2">Every 2 hours</option>
                <option value="4">Every 4 hours</option>
                <option value="6">Every 6 hours</option>
                <option value="12">Every 12 hours</option>
                <option value="24">Every 24 hours</option>
                <option value="0">Manual only</option>
              </select>
            </div>
            <div class="form-field">
              <label for="stPerFetch">Items Checked Per Search</label>
              <select id="stPerFetch" class="select">
                <option value="42">42 items (fastest)</option>
                <option value="84">84 items (recommended)</option>
                <option value="126">126 items (max per page)</option>
              </select>
            </div>
            <div class="form-field">
              <label for="stPlatform">Appearance / OS Style</label>
              <select id="stPlatform" class="select" onchange="applyPlatform(this.value)">
                <option value="auto">Auto (Detect OS)</option>
                <option value="apple">macOS / iOS (Liquid Glass)</option>
                <option value="windows">Windows 11 (Fluent)</option>
                <option value="android">Android (Material You)</option>
              </select>
              <span class="form-hint" id="stPlatformHint"></span>
            </div>
            <div class="form-field">
              <label for="stTheme">Color Mode</label>
              <select id="stTheme" class="select" onchange="applyThemeMode(this.value)">
                <option value="auto">Auto (Follow System)</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
              <span class="form-hint">Matches Safari / system light or dark automatically when set to Auto.</span>
            </div>
            <div class="form-field full" id="stPwaBox" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;">
              <div>
                <div style="font-size:12.5px;font-weight:700;">Install as App (PWA)</div>
                <div class="form-hint" id="stInstallHint">Works as a standalone app on iOS, Android, and Windows Chrome.</div>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="stInstallBtn" style="display:none" onclick="installPwaApp()">📲 Install App</button>
            </div>
            <div class="form-field full">
              <label for="stPasscode">Optional App Passcode</label>
              <input id="stPasscode" type="password" class="input" placeholder="Leave blank to keep current (or type new)" />
              <label style="display:flex;align-items:center;gap:6px;font-weight:500;margin-top:4px;">
                <input type="checkbox" id="stClearPasscode" /> Remove passcode lock
              </label>
            </div>
            <div class="form-field full" id="stLastCronInfo" style="font-size:12px;color:var(--text-subtle);"></div>
            <div class="form-field full" id="stQuotaCard" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:10px 12px;font-size:12px;"></div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" onclick="closeModal('settingsModal')">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Settings</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Sync Logs Modal -->
  <div class="modal-backdrop" id="logsModal">
    <div class="modal modal-lg">
      <div class="modal-header">
        <h2 class="modal-title">Recent Sync History</h2>
        <button class="modal-close" onclick="closeModal('logsModal')">&times;</button>
      </div>
      <div class="modal-body" id="logsBody">Loading...</div>
    </div>
  </div>

  <!-- Display Name Modal -->
  <div class="modal-backdrop" id="displayNameModal">
    <div class="modal" style="max-width:420px;">
      <div class="modal-header">
        <h2 class="modal-title">Change Display Name</h2>
        <button class="modal-close" onclick="closeModal('displayNameModal')">&times;</button>
      </div>
      <form onsubmit="saveDisplayNameForm(event)">
        <div class="modal-body">
          <div class="form-field">
            <label for="dnInput">Your Display Name</label>
            <input id="dnInput" class="input" maxlength="32" placeholder="e.g. Ellie" />
            <span class="form-hint">Updates immediately for all users in the account switcher and page headers. Leave blank to reset to default.</span>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn" onclick="closeModal('displayNameModal')">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Name</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Passcode Prompt Modal -->
  <div class="modal-backdrop" id="lockModal">
    <div class="modal" style="max-width:380px;">
      <div class="modal-header"><h2 class="modal-title">Enter Passcode</h2></div>
      <form onsubmit="submitPasscode(event)">
        <div class="modal-body">
          <input id="lockInput" type="password" class="input" placeholder="Passcode" required autofocus />
        </div>
        <div class="modal-footer">
          <button type="submit" class="btn btn-primary">Unlock</button>
        </div>
      </form>
    </div>
  </div>

  <div class="toast-wrap" id="toastWrap"></div>

  <script>
    var COLORS = ["#2563eb", "#7c3aed", "#db2777", "#dc2626", "#ea580c", "#16a34a", "#0d9488", "#475569"];
    var state = {
      view: "new",
      searchId: null,
      groupName: null,
      searchTab: "new",
      layout: localStorage.getItem("lbr_layout") || "grid",
      searches: [],
      groups: [],
      summary: { total_new: 0, total_favorites: 0, total_ending_soon: 0, total_price_drops: 0, total_active: 0, total_hidden: 0 },
      settings: {},
      quota: null,
      items: [],
      me: "",
      viewingAccount: "",
      isOwnPage: true,
      accounts: [],
      editOtherUnlocked: false,
      modalPieceId: null,
      selectedColor: COLORS[0],
      passcode: localStorage.getItem("lbr_passcode") || "",
      refreshing: false,
      draggingSearchId: null,
      collapsedGroups: JSON.parse(localStorage.getItem("lbr_collapsed_groups") || "{}")
    };

    var filterTimer = null;
    var deferredInstallPrompt = null;
    var systemDarkQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

    function detectPlatform() {
      var ua = (navigator.userAgent || "").toLowerCase();
      var plat = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "").toLowerCase();
      if (/android/.test(ua) || /android/.test(plat)) return "android";
      if (/mac|iphone|ipad|ipod|darwin/.test(ua) || /mac|iphone|ipad|ipod/.test(plat)) return "apple";
      if (/win/.test(ua) || /win/.test(plat)) return "windows";
      return "windows";
    }

    function isAppleMobileDevice() {
      var ua = (navigator.userAgent || "").toLowerCase();
      var plat = ((navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "").toLowerCase();
      return /iphone|ipad|ipod/.test(ua) || (plat.indexOf("mac") !== -1 && (navigator.maxTouchPoints || 0) > 1);
    }

    function getSurfaceThemeColor(platform, theme) {
      if (platform === "apple") {
        if (theme === "dark") return isAppleMobileDevice() ? "#000000" : "#1c1c1e";
        return "#f2f2f7";
      }
      if (platform === "android") {
        return theme === "dark" ? "#191c20" : "#f2f3fa";
      }
      return theme === "dark" ? "#202020" : "#f3f3f3";
    }

    function getThemeMode() {
      try {
        var m = localStorage.getItem("lbr_theme_mode");
        if (m === "light" || m === "dark" || m === "auto") return m;
      } catch (e) {}
      return "auto";
    }

    function resolveTheme(mode) {
      if (mode === "light" || mode === "dark") return mode;
      return systemDarkQuery && systemDarkQuery.matches ? "dark" : "light";
    }

    function syncThemeChrome() {
      var r = document.documentElement;
      var platform = r.getAttribute("data-platform") || detectPlatform();
      var mode = getThemeMode();
      var theme = resolveTheme(mode);
      r.setAttribute("data-theme", theme);
      r.setAttribute("data-theme-mode", mode);
      r.style.colorScheme = theme;
      if (isAppleMobileDevice()) r.setAttribute("data-apple-mobile", "true");
      else r.removeAttribute("data-apple-mobile");

      var csMeta = document.querySelector('meta[name="color-scheme"]');
      if (csMeta) csMeta.setAttribute("content", theme);

      var dynMeta = document.getElementById("themeColorMeta");
      if (dynMeta) dynMeta.setAttribute("content", getSurfaceThemeColor(platform, theme));

      var thBtn = document.getElementById("themeBtn");
      if (thBtn) {
        thBtn.textContent = mode === "auto" ? "🌗" : theme === "dark" ? "🌙" : "☀️";
        thBtn.title = "Color mode: " + (mode === "auto" ? "Auto (" + theme + ")" : mode) + " (click to switch)";
      }
      var stSel = document.getElementById("stTheme");
      if (stSel) stSel.value = mode;
    }

    function applyPlatform(mode) {
      var chosen = mode && mode !== "auto" ? mode : detectPlatform();
      if (chosen !== "apple" && chosen !== "windows" && chosen !== "android") {
        chosen = detectPlatform();
      }
      document.documentElement.setAttribute("data-platform", chosen);
      syncThemeChrome();
    }

    function initPlatform() {
      applyPlatform(localStorage.getItem("lbr_platform") || "auto");
      if (isAppleMobileDevice()) {
        var tb = document.querySelector(".topbar");
        var cr = document.querySelector(".controls-row");
        if (tb && cr && cr.parentElement === tb && tb.parentElement) {
          tb.parentElement.insertBefore(cr, tb.nextSibling);
        }
      }
      syncTopbarScrolled();
    }

    function applyThemeMode(mode) {
      var clean = (mode === "light" || mode === "dark") ? mode : "auto";
      try {
        localStorage.setItem("lbr_theme_mode", clean);
      } catch (e) {}
      syncThemeChrome();
    }

    function initTheme() {
      syncThemeChrome();
    }

    function toggleTheme() {
      var mode = getThemeMode();
      var resolved = resolveTheme(mode);
      var sysIsDark = Boolean(systemDarkQuery && systemDarkQuery.matches);
      var next;
      if (mode === "auto") next = resolved === "dark" ? "light" : "dark";
      else if (mode === "dark") next = sysIsDark ? "light" : "auto";
      else next = !sysIsDark ? "dark" : "auto";
      applyThemeMode(next);
      toast(next === "auto" ? "Theme: Auto (matching OS)" : ("Theme: " + (next === "dark" ? "Dark" : "Light")));
    }

    function syncIfAutoTheme() {
      if (getThemeMode() === "auto") syncThemeChrome();
    }

    if (systemDarkQuery) {
      if (typeof systemDarkQuery.addEventListener === "function") {
        systemDarkQuery.addEventListener("change", syncIfAutoTheme);
      } else if (typeof systemDarkQuery.addListener === "function") {
        systemDarkQuery.addListener(syncIfAutoTheme);
      }
    }
    document.addEventListener("visibilitychange", function() {
      if (!document.hidden) syncIfAutoTheme();
    });
    window.addEventListener("focus", syncIfAutoTheme);
    window.addEventListener("pageshow", syncIfAutoTheme);

    function syncTopbarScrolled() {
      var tb = document.querySelector(".topbar");
      if (tb) tb.classList.toggle("scrolled", (window.scrollY || window.pageYOffset || 0) > 8);
    }
    window.addEventListener("scroll", syncTopbarScrolled, { passive: true });

    window.addEventListener("beforeinstallprompt", function(e) {
      e.preventDefault();
      deferredInstallPrompt = e;
      var btn = document.getElementById("stInstallBtn");
      if (btn) btn.style.display = "inline-flex";
    });

    async function installPwaApp() {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } catch (err) {}
      deferredInstallPrompt = null;
      var btn = document.getElementById("stInstallBtn");
      if (btn) btn.style.display = "none";
    }

    function toggleLayout() {
      state.layout = state.layout === "grid" ? "list" : "grid";
      localStorage.setItem("lbr_layout", state.layout);
      document.getElementById("layoutToggleBtn").textContent = state.layout === "grid" ? "⊞ Grid" : "☰ List";
      renderItems();
    }

    function closeSidebar() {
      var sb = document.getElementById("sidebar");
      var bd = document.getElementById("sidebarBackdrop");
      if (sb) sb.classList.remove("open");
      if (bd) bd.classList.remove("open");
    }

    function toggleSidebar() {
      var sb = document.getElementById("sidebar");
      var bd = document.getElementById("sidebarBackdrop");
      if (!sb) return;
      var nextOpen = !sb.classList.contains("open");
      sb.classList.toggle("open", nextOpen);
      if (bd) bd.classList.toggle("open", nextOpen);
    }

    function toast(msg, isError, undoLabel, undoFn) {
      var wrap = document.getElementById("toastWrap");
      var el = document.createElement("div");
      el.className = "toast" + (isError ? " error" : "");
      var span = document.createElement("span");
      span.textContent = msg;
      el.appendChild(span);
      if (undoLabel && typeof undoFn === "function") {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "toast-undo";
        btn.textContent = undoLabel;
        btn.onclick = function() {
          el.remove();
          undoFn();
        };
        el.appendChild(btn);
      }
      wrap.appendChild(el);
      setTimeout(function() { if (el.parentNode) el.remove(); }, undoFn ? 5200 : 3400);
    }

    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function formatBRL(cents) {
      if (cents === null || cents === undefined) return "Price N/A";
      return "R$ " + (Number(cents) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function relativeTime(iso) {
      if (!iso) return "Never";
      var diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
      if (diff < 60) return "just now";
      if (diff < 3600) return Math.floor(diff / 60) + "m ago";
      if (diff < 86400) return Math.floor(diff / 3600) + "h ago";
      return Math.floor(diff / 86400) + "d ago";
    }

    function formatUrgency(iso) {
      if (!iso) return { text: "", cls: "" };
      var diffMs = new Date(iso).getTime() - Date.now();
      if (diffMs < -2 * 3600 * 1000) return { text: "Ended", cls: "ended" };
      if (diffMs < 0) return { text: "Ending now", cls: "soon" };
      var hrs = Math.floor(diffMs / 3600000);
      if (hrs < 1) return { text: "In " + Math.max(1, Math.floor(diffMs / 60000)) + "m", cls: "soon" };
      if (hrs < 24) return { text: "In " + hrs + "h", cls: "soon" };
      var days = Math.floor(hrs / 24);
      if (days <= 3) return { text: "In " + days + "d", cls: "" };
      return { text: "", cls: "" };
    }

    function highResImg(url) {
      if (!url) return "";
      return url.replace("/img_m/", "/img_g/");
    }

    function canEditCurrentPage() {
      return state.isOwnPage || state.editOtherUnlocked;
    }

    async function api(path, options) {
      var opts = options || {};
      var headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
      var targetAcct = opts.account !== undefined ? opts.account : state.viewingAccount;
      if (targetAcct) headers["X-Radar-Account"] = targetAcct;
      if (state.passcode) headers["X-App-Passcode"] = state.passcode;
      var fetchOpts = Object.assign({}, opts, { headers: headers });
      delete fetchOpts.account;
      var res = await fetch(path, fetchOpts);
      if (res.status === 401) {
        document.getElementById("lockModal").classList.add("open");
        throw new Error("Passcode required");
      }
      var data = await res.json().catch(function() { return {}; });
      if (!res.ok) {
        throw new Error(data.error || ("HTTP " + res.status));
      }
      return data;
    }

    function submitPasscode(e) {
      e.preventDefault();
      state.passcode = document.getElementById("lockInput").value;
      localStorage.setItem("lbr_passcode", state.passcode);
      document.getElementById("lockModal").classList.remove("open");
      bootstrap();
    }

    function getViewingAccountInfo() {
      return (state.accounts || []).find(function(a) { return a.email === state.viewingAccount; }) || null;
    }

    function renderAccountSwitcher() {
      var el = document.getElementById("accountSwitcher");
      if (!el) return;
      var list = state.accounts || [];
      if (list.length <= 1) {
        el.style.display = "none";
        el.innerHTML = "";
        return;
      }
      el.style.display = "grid";
      el.innerHTML = list.map(function(acct) {
        var active = acct.email === state.viewingAccount;
        var enc = encArg(acct.email);
        return '<div role="button" tabindex="0" class="account-tab' + (active ? ' active' : '') + '" title="' + esc(acct.email) + '" onclick="switchAccountEnc(\'' + enc + '\')" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();switchAccountEnc(\'' + enc + '\')}">' +
          '<span class="account-tab-label">' + esc(acct.label) + '</span>' +
          (acct.is_me ? '<span class="account-you-tag">You</span>' : '') +
          (acct.is_me ? '<button type="button" class="account-edit-btn" title="Change your display name (updates for all users)" aria-label="Change your display name" onclick="openDisplayNameModal(event)">✎</button>' : '') +
          (acct.new_count > 0 ? '<span class="account-badge">' + acct.new_count + '</span>' : '') +
        '</div>';
      }).join("");
    }

    function openDisplayNameModal(e) {
      if (e) {
        e.stopPropagation();
        e.preventDefault();
      }
      var inp = document.getElementById("dnInput");
      if (inp) {
        var meInfo = (state.accounts || []).find(function(a) { return a.is_me; });
        inp.value = (state.settings && state.settings.my_display_name) || (meInfo && meInfo.label) || "";
      }
      document.getElementById("displayNameModal").classList.add("open");
      setTimeout(function() { if (inp) { inp.focus(); inp.select(); } }, 30);
    }

    async function saveDisplayNameForm(e) {
      e.preventDefault();
      var inp = document.getElementById("dnInput");
      var name = inp ? inp.value.trim().slice(0, 32) : "";
      try {
        await api("/api/settings", {
          method: "PATCH",
          account: state.me || undefined,
          body: JSON.stringify({ display_name: name })
        });
        closeModal("displayNameModal");
        toast(name ? ('Display name set to "' + name + '" for all users') : "Display name reset to default");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function renderViewingBanner() {
      var banner = document.getElementById("viewingBanner");
      if (!banner) return;
      if (state.isOwnPage || !state.viewingAccount) {
        banner.style.display = "none";
        banner.innerHTML = "";
        return;
      }
      var acct = getViewingAccountInfo();
      var label = acct ? acct.label : state.viewingAccount;
      var unlocked = state.editOtherUnlocked;
      banner.className = "viewing-banner" + (unlocked ? " unlocked" : "");
      banner.style.display = "flex";
      banner.innerHTML =
        '<div>' +
          '<b>Viewing ' + esc(label) + '\'s page</b> · ' +
          (unlocked
            ? 'Editing unlocked (changes affect ' + esc(label) + '\'s lists)'
            : 'Read-only mode (❤️ saves lots to your own Favorites)') +
        '</div>' +
        '<div class="viewing-banner-actions">' +
          '<button type="button" class="btn btn-sm" onclick="toggleEditOther()">' + (unlocked ? '🔒 Lock Read-Only' : '🔓 Unlock Editing') + '</button>' +
          '<button type="button" class="btn btn-primary btn-sm" onclick="switchAccount(\'\')">← Back to My Page</button>' +
        '</div>';
    }

    function switchAccountEnc(enc) {
      switchAccount(decodeURIComponent(enc));
    }

    function switchAccount(email) {
      var next = email || state.me || "";
      if (next === state.viewingAccount && state.isOwnPage === (next === state.me)) return;
      state.viewingAccount = next;
      state.editOtherUnlocked = false;
      state.view = "new";
      state.searchId = null;
      state.groupName = null;
      closeSidebar();
      bootstrap();
    }

    function toggleEditOther() {
      state.editOtherUnlocked = !state.editOtherUnlocked;
      renderViewingBanner();
      renderSidebar();
      updateHeader();
      renderItems();
    }

    async function bootstrap() {
      try {
        var data = await api("/api/bootstrap");
        if (data.auth) {
          state.me = data.auth.me || "";
          state.viewingAccount = data.auth.viewing || state.me;
          state.isOwnPage = Boolean(data.auth.is_own_page);
          if (state.isOwnPage) state.editOtherUnlocked = false;
          state.accounts = data.auth.accounts || [];
        }
        state.searches = data.searches || [];
        state.groups = data.groups || [];
        state.summary = data.summary || state.summary;
        state.settings = data.settings || {};
        state.quota = data.quota || state.quota;
        renderAccountSwitcher();
        renderViewingBanner();
        renderSidebar();
        updateHeader();
        await loadItems();
      } catch (err) {
        if (err.message !== "Passcode required") toast(err.message, true);
      }
    }

    function encArg(str) {
      return encodeURIComponent(String(str || "")).replace(/'/g, "%27");
    }

    function toggleGroupCollapseEnc(enc, event) {
      if (event) event.stopPropagation();
      var gname = decodeURIComponent(enc);
      state.collapsedGroups[gname] = !state.collapsedGroups[gname];
      try {
        localStorage.setItem("lbr_collapsed_groups", JSON.stringify(state.collapsedGroups));
      } catch (e) {}
      renderSidebar();
    }

    function selectGroupEnc(enc) {
      selectGroup(decodeURIComponent(enc));
    }

    function selectGroup(groupName) {
      state.view = "group";
      state.groupName = groupName;
      state.searchId = null;
      var grp = state.groups.find(function(x) { return x.name === groupName; });
      state.searchTab = grp && grp.new_count > 0 ? "new" : "active";
      closeSidebar();
      renderSidebar();
      updateHeader();
      loadItems();
    }

    function openGroupNewSearchEnc(enc, event) {
      if (event) event.stopPropagation();
      openSearchModal(null, null, decodeURIComponent(enc));
    }

    async function renameGroupEnc(enc, event) {
      if (event) event.stopPropagation();
      await renameGroupPrompt(decodeURIComponent(enc));
    }

    async function renameGroupPrompt(oldName) {
      var nextName = prompt("Rename group \"" + oldName + "\" (leave blank to ungroup all its searches):", oldName);
      if (nextName === null) return;
      var trimmed = nextName.trim();
      if (trimmed === oldName) return;
      try {
        await api("/api/groups", {
          method: "PATCH",
          body: JSON.stringify({ old_name: oldName, new_name: trimmed })
        });
        if (state.view === "group" && state.groupName === oldName) {
          if (trimmed) state.groupName = trimmed;
          else state.view = "new";
        }
        toast(trimmed ? "Group renamed" : "Searches ungrouped");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function openGroupModal() {
      document.getElementById("gfName").value = "";
      document.getElementById("groupModal").classList.add("open");
      setTimeout(function() { document.getElementById("gfName").focus(); }, 40);
    }

    async function saveGroupForm(e) {
      e.preventDefault();
      var name = document.getElementById("gfName").value.trim();
      if (!name) return;
      var btn = document.getElementById("gfSubmitBtn");
      btn.disabled = true;
      try {
        var res = await api("/api/groups", {
          method: "POST",
          body: JSON.stringify({ name: name })
        });
        var finalName = (res.group && res.group.name) || name;
        state.collapsedGroups[finalName] = false;
        try { localStorage.setItem("lbr_collapsed_groups", JSON.stringify(state.collapsedGroups)); } catch (err2) {}
        closeModal("groupModal");
        toast('Group "' + finalName + '" ready — drag searches into it');
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      } finally {
        btn.disabled = false;
      }
    }

    function onSearchDragStart(e, searchId) {
      state.draggingSearchId = searchId;
      if (e.dataTransfer) {
        e.dataTransfer.setData("text/plain", String(searchId));
        e.dataTransfer.effectAllowed = "move";
      }
      if (e.currentTarget) e.currentTarget.classList.add("dragging");
      var sr = state.searches.find(function(x) { return x.id === searchId; });
      var uz = document.getElementById("ungroupDropzone");
      if (uz && sr && String(sr.group_name || "").trim()) {
        uz.classList.add("visible");
      }
    }

    function onSearchDragEnd() {
      state.draggingSearchId = null;
      document.querySelectorAll(".search-row.dragging").forEach(function(el) { el.classList.remove("dragging"); });
      document.querySelectorAll(".drop-target").forEach(function(el) { el.classList.remove("drop-target"); });
      var uz = document.getElementById("ungroupDropzone");
      if (uz) uz.classList.remove("visible");
    }

    function onGroupDragOver(e) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (e.currentTarget) e.currentTarget.classList.add("drop-target");
    }

    function onGroupDragLeave(e) {
      if (e.currentTarget && !e.currentTarget.contains(e.relatedTarget)) {
        e.currentTarget.classList.remove("drop-target");
      }
    }

    function onGroupDrop(e, enc) {
      e.preventDefault();
      if (e.currentTarget) e.currentTarget.classList.remove("drop-target");
      var rawId = state.draggingSearchId || (e.dataTransfer ? Number(e.dataTransfer.getData("text/plain")) : 0);
      var targetGroup = decodeURIComponent(enc);
      onSearchDragEnd();
      if (rawId && targetGroup) moveSearchToGroup(rawId, targetGroup);
    }

    function onUngroupDragOver(e) {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (e.currentTarget) e.currentTarget.classList.add("drop-target");
    }

    function onUngroupDragLeave(e) {
      if (e.currentTarget && !e.currentTarget.contains(e.relatedTarget)) {
        e.currentTarget.classList.remove("drop-target");
      }
    }

    function onUngroupDrop(e) {
      e.preventDefault();
      if (e.currentTarget) e.currentTarget.classList.remove("drop-target");
      var rawId = state.draggingSearchId || (e.dataTransfer ? Number(e.dataTransfer.getData("text/plain")) : 0);
      onSearchDragEnd();
      if (rawId) moveSearchToGroup(rawId, "");
    }

    async function moveSearchToGroup(searchId, targetGroup) {
      var sr = state.searches.find(function(x) { return x.id === searchId; });
      if (!sr) return;
      var prevGroup = String(sr.group_name || "").trim();
      var nextGroup = String(targetGroup || "").trim();
      if (prevGroup === nextGroup) return;

      if (nextGroup) {
        state.collapsedGroups[nextGroup] = false;
        try { localStorage.setItem("lbr_collapsed_groups", JSON.stringify(state.collapsedGroups)); } catch (err2) {}
      }
      sr.group_name = nextGroup;
      renderSidebar();
      try {
        await api("/api/searches/" + searchId, {
          method: "PATCH",
          body: JSON.stringify({ group_name: nextGroup })
        });
        toast(nextGroup ? ('Moved "' + sr.name + '" to ' + nextGroup) : ('Removed "' + sr.name + '" from group'));
        await bootstrap();
      } catch (err) {
        sr.group_name = prevGroup;
        renderSidebar();
        toast(err.message, true);
      }
    }

    function renderSearchRowHtml(sr, isChild) {
      var active = state.view === "search" && state.searchId === sr.id;
      var editable = canEditCurrentPage();
      var metaParts = [sr.keyword];
      if (sr.uf && sr.uf !== "*") metaParts.push(sr.uf);
      if (sr.max_price) metaParts.push("<= R$" + sr.max_price);
      if (sr.source === "pos") metaParts.push("Pós");
      var dragAttr = editable
        ? ' draggable="true" ondragstart="onSearchDragStart(event, ' + sr.id + ')" ondragend="onSearchDragEnd(event)"'
        : '';
      return '<div class="search-row' + (isChild ? ' group-child-row' : '') + '"' + dragAttr + '>' +
        '<button class="nav-item' + (active ? ' active' : '') + '" onclick="selectSearch(' + sr.id + ')">' +
          '<span class="nav-left">' +
            (editable ? '<span class="drag-grip" title="Drag into a group">⋮⋮</span>' : '') +
            '<span class="search-dot" style="background:' + esc(sr.color) + '"></span>' +
            '<span class="nav-text">' +
              '<div class="nav-name">' + esc(sr.name) + '</div>' +
              '<div class="nav-meta">' + esc(metaParts.join(" · ")) + '</div>' +
            '</span>' +
          '</span>' +
          '<span class="nav-right">' +
            (sr.last_error ? '<span class="err-dot" title="' + esc(sr.last_error) + '"></span>' : '') +
            (sr.new_count > 0 ? '<span class="badge-new">' + sr.new_count + '</span>' : '<span class="badge-count">' + (sr.active_count || 0) + '</span>') +
          '</span>' +
        '</button>' +
        (editable
          ? '<div class="search-hover-actions">' +
              '<button class="icon-btn-xs" title="Refresh" onclick="refreshOneSearch(' + sr.id + ', event)">↻</button>' +
              '<button class="icon-btn-xs" title="Edit" onclick="openSearchModal(' + sr.id + ', event)">✎</button>' +
            '</div>'
          : '') +
      '</div>';
    }

    function renderGroupBlockHtml(gName, children) {
      var grpStats = state.groups.find(function(x) { return x.name === gName; }) || {};
      var editable = canEditCurrentPage();
      var isCollapsed = Boolean(state.collapsedGroups[gName]);
      var isActiveGroup = state.view === "group" && state.groupName === gName;
      var enc = encArg(gName);
      var newCnt = Number(grpStats.new_count || 0);
      var actCnt = Number(grpStats.active_count || 0);
      var childrenHtml = children.length > 0
        ? children.map(function(ch) { return renderSearchRowHtml(ch, true); }).join("")
        : '<div class="group-empty-hint">' + (editable ? 'Drag searches here' : 'Empty group') + '</div>';
      var dropAttrs = editable
        ? ' ondragover="onGroupDragOver(event)" ondragleave="onGroupDragLeave(event)" ondrop="onGroupDrop(event, \'' + enc + '\')"'
        : '';

      return '<div class="group-block"' + dropAttrs + '>' +
        '<div class="group-row">' +
          '<button type="button" class="group-toggle" title="' + (isCollapsed ? 'Expand group' : 'Collapse group') + '" onclick="toggleGroupCollapseEnc(\'' + enc + '\', event)">' +
            (isCollapsed ? '+' : '−') +
          '</button>' +
          '<button type="button" class="nav-item group-header-btn' + (isActiveGroup ? ' active' : '') + '" onclick="selectGroupEnc(\'' + enc + '\')">' +
            '<span class="nav-left">' +
              '<span class="nav-text"><div class="nav-name">' + esc(gName) + '</div></span>' +
            '</span>' +
            '<span class="nav-right">' +
              (newCnt > 0 ? '<span class="badge-new">' + newCnt + '</span>' : '<span class="badge-count">' + actCnt + '</span>') +
            '</span>' +
          '</button>' +
          (editable
            ? '<div class="search-hover-actions">' +
                '<button class="icon-btn-xs" title="Add search to group" onclick="openGroupNewSearchEnc(\'' + enc + '\', event)">+</button>' +
                '<button class="icon-btn-xs" title="Rename / Ungroup" onclick="renameGroupEnc(\'' + enc + '\', event)">✎</button>' +
              '</div>'
            : '') +
        '</div>' +
        '<div class="group-children' + (isCollapsed ? ' collapsed' : '') + '">' +
          childrenHtml +
        '</div>' +
      '</div>';
    }

    function renderSidebar() {
      var editable = canEditCurrentPage();
      var ctasEl = document.getElementById("savedSearchCtas");
      if (ctasEl) ctasEl.style.display = editable ? "flex" : "none";
      var refAllEl = document.getElementById("refreshAllBtn");
      if (refAllEl) refAllEl.style.display = editable ? "inline-flex" : "none";

      var s = state.summary;
      var cntNew = document.getElementById("cntNew");
      cntNew.textContent = s.total_new || 0;
      cntNew.style.display = s.total_new > 0 ? "inline-block" : "none";
      document.getElementById("cntFav").textContent = s.total_favorites || 0;
      document.getElementById("cntEnding").textContent = s.total_ending_soon || 0;
      var cntDropsEl = document.getElementById("cntDrops");
      if (cntDropsEl) {
        var dropCnt = Number(s.total_price_drops || 0);
        cntDropsEl.textContent = dropCnt;
        cntDropsEl.classList.toggle("has-drops", dropCnt > 0);
      }
      document.getElementById("cntAll").textContent = s.total_active || 0;
      var cntHiddenEl = document.getElementById("cntHidden");
      if (cntHiddenEl) cntHiddenEl.textContent = s.total_hidden || 0;

      var autoOn = state.settings.auto_sync_enabled === "true" && Number(state.settings.refresh_interval_hours || 4) > 0;
      document.getElementById("autoDot").className = "dot-pulse" + (autoOn ? "" : " off");
      document.getElementById("autoStatusText").textContent = autoOn
        ? "Auto: every " + state.settings.refresh_interval_hours + "h"
        : "Auto: manual only";

      document.querySelectorAll(".nav-item[data-view]").forEach(function(btn) {
        btn.classList.toggle("active", state.view === btn.getAttribute("data-view"));
      });

      var list = document.getElementById("savedSearchesList");
      if (state.searches.length === 0 && state.groups.length === 0) {
        list.innerHTML = '<div style="padding:10px;font-size:12.5px;color:var(--text-subtle);">' +
          (editable ? 'No saved searches yet. Click <b>+ New</b> to start tracking!' : 'No saved searches on this page yet.') +
          '</div>';
        return;
      }

      var byGroup = Object.create(null);
      state.searches.forEach(function(sr) {
        var g = String(sr.group_name || "").trim();
        if (g) {
          if (!byGroup[g]) byGroup[g] = [];
          byGroup[g].push(sr);
        }
      });

      var seenGroups = Object.create(null);
      var html = [];

      // Show empty custom groups cleanly at top so newly created groups are immediately drop targets
      state.groups.forEach(function(grp) {
        var gName = String(grp.name || "").trim();
        if (!gName || (byGroup[gName] && byGroup[gName].length > 0)) return;
        if (seenGroups[gName]) return;
        seenGroups[gName] = true;
        html.push(renderGroupBlockHtml(gName, []));
      });

      state.searches.forEach(function(sr) {
        var g = String(sr.group_name || "").trim();
        if (!g) {
          html.push(renderSearchRowHtml(sr, false));
          return;
        }
        if (seenGroups[g]) return;
        seenGroups[g] = true;
        html.push(renderGroupBlockHtml(g, byGroup[g] || []));
      });

      list.innerHTML = html.join("");
    }

    function updateHeader() {
      var editable = canEditCurrentPage();
      var titleEl = document.getElementById("viewTitle");
      var syncPill = document.getElementById("metaSyncPill");
      var totalPill = document.getElementById("metaTotalPill");
      var filterPill = document.getElementById("metaFilterPill");
      var tabs = document.getElementById("searchTabs");
      var refreshBtn = document.getElementById("refreshCurrentBtn");
      var markBtn = document.getElementById("markSeenBtn");
      var editBtn = document.getElementById("editSearchBtn");
      var exportFavBtn = document.getElementById("exportFavBtn");
      var cloneBtn = document.getElementById("cloneSearchBtn");

      syncPill.style.display = "none";
      totalPill.style.display = "none";
      filterPill.style.display = "none";
      tabs.style.display = "none";
      refreshBtn.style.display = "none";
      markBtn.style.display = "none";
      editBtn.style.display = "none";
      if (cloneBtn) cloneBtn.style.display = (!state.isOwnPage && state.view === "search") ? "inline-flex" : "none";
      if (exportFavBtn) exportFavBtn.style.display = state.view === "favorites" ? "inline-flex" : "none";

      if (state.view === "group") {
        var grp = state.groups.find(function(x) { return x.name === state.groupName; });
        if (!grp) {
          selectView("new");
          return;
        }
        titleEl.textContent = grp.name;
        syncPill.textContent = grp.search_count + (grp.search_count === 1 ? " search" : " searches");
        syncPill.style.display = "inline-flex";

        tabs.style.display = "inline-flex";
        document.getElementById("tabNewCnt").textContent = grp.new_count || 0;
        document.getElementById("tabActiveCnt").textContent = grp.active_count || 0;
        document.getElementById("tabEndedCnt").textContent = grp.ended_count || 0;
        var tabHidG = document.getElementById("tabHiddenCnt");
        if (tabHidG) tabHidG.textContent = grp.hidden_count || 0;
        document.querySelectorAll(".tab-btn").forEach(function(b) {
          b.classList.toggle("active", b.getAttribute("data-tab") === state.searchTab);
        });

        if (editable) {
          refreshBtn.textContent = "↻ Refresh Group";
          refreshBtn.style.display = "inline-flex";
          editBtn.textContent = "✎ Rename Group";
          editBtn.style.display = "inline-flex";
          if ((grp.new_count || 0) > 0) markBtn.style.display = "inline-flex";
        }
      } else if (state.view === "search") {
        var sr = state.searches.find(function(x) { return x.id === state.searchId; });
        if (!sr) {
          selectView("new");
          return;
        }
        titleEl.textContent = sr.name;
        syncPill.textContent = "Synced " + relativeTime(sr.last_synced_at);
        syncPill.style.display = "inline-flex";
        if (sr.total_remote_count) {
          totalPill.textContent = sr.total_remote_count + " on site";
          totalPill.style.display = "inline-flex";
        }
        var fParts = ['"' + sr.keyword + '"'];
        if (sr.group_name) fParts.push("Group: " + sr.group_name);
        if (sr.uf && sr.uf !== "*") fParts.push("UF: " + sr.uf);
        if (sr.min_price) fParts.push("Min R$ " + sr.min_price);
        if (sr.max_price) fParts.push("Max R$ " + sr.max_price);
        filterPill.textContent = fParts.join(" · ");
        filterPill.style.display = "inline-flex";

        tabs.style.display = "inline-flex";
        document.getElementById("tabNewCnt").textContent = sr.new_count || 0;
        document.getElementById("tabActiveCnt").textContent = sr.active_count || 0;
        document.getElementById("tabEndedCnt").textContent = sr.ended_count || 0;
        var tabHidS = document.getElementById("tabHiddenCnt");
        if (tabHidS) tabHidS.textContent = sr.hidden_count || 0;
        document.querySelectorAll(".tab-btn").forEach(function(b) {
          b.classList.toggle("active", b.getAttribute("data-tab") === state.searchTab);
        });

        if (editable) {
          refreshBtn.textContent = "↻ Refresh Search";
          refreshBtn.style.display = "inline-flex";
          editBtn.textContent = "✎ Edit";
          editBtn.style.display = "inline-flex";
          if ((sr.new_count || 0) > 0) markBtn.style.display = "inline-flex";
        }
      } else {
        var titles = {
          new: "New Arrivals",
          favorites: "Favorites",
          ending: "Ending Soon (48h)",
          price_drops: "Price Drops",
          all: "All Tracked Items",
          hidden: "Hidden / Archived"
        };
        titleEl.textContent = titles[state.view] || "Items";
        if (editable && state.view === "new" && state.summary.total_new > 0) {
          markBtn.style.display = "inline-flex";
        }
      }
    }

    function selectView(view) {
      state.view = view;
      state.searchId = null;
      state.groupName = null;
      closeSidebar();
      renderSidebar();
      updateHeader();
      loadItems();
    }

    function selectSearch(id) {
      state.view = "search";
      state.searchId = id;
      state.groupName = null;
      var sr = state.searches.find(function(x) { return x.id === id; });
      state.searchTab = sr && sr.new_count > 0 ? "new" : "active";
      closeSidebar();
      renderSidebar();
      updateHeader();
      loadItems();
    }

    function setSearchTab(tab) {
      state.searchTab = tab;
      updateHeader();
      loadItems();
    }

    function debouncedLoadItems() {
      clearTimeout(filterTimer);
      filterTimer = setTimeout(loadItems, 220);
    }

    async function loadItems() {
      var params = new URLSearchParams();
      params.set("view", state.view);
      if (state.view === "search" && state.searchId) {
        params.set("search_id", String(state.searchId));
        params.set("tab", state.searchTab);
      } else if (state.view === "group" && state.groupName) {
        params.set("group", state.groupName);
        params.set("tab", state.searchTab);
      }
      var q = document.getElementById("filterQuery").value.trim();
      var maxPriceEl = document.getElementById("filterMaxPrice");
      var maxPrice = maxPriceEl ? maxPriceEl.value.trim() : "";
      var uf = document.getElementById("filterUf").value;
      var sort = document.getElementById("filterSort").value;
      if (q) params.set("q", q);
      if (maxPrice) params.set("max_price", maxPrice);
      if (uf && uf !== "*") params.set("uf", uf);
      if (sort) params.set("sort", sort);

      try {
        var data = await api("/api/items?" + params.toString());
        state.items = data.items || [];
        var exportBtn = document.getElementById("exportFavBtn");
        if (exportBtn) {
          exportBtn.style.display = (state.view === "favorites" && state.items.length > 0) ? "inline-flex" : "none";
        }
        renderItems();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function renderItems() {
      var area = document.getElementById("contentArea");
      var editable = canEditCurrentPage();
      if (state.searches.length === 0 && state.view !== "favorites" && state.view !== "hidden") {
        var acctInfo = getViewingAccountInfo();
        var acctLabel = acctInfo ? acctInfo.label : "your account";
        area.innerHTML =
          '<div class="empty-box">' +
            '<h2>' + (state.isOwnPage ? 'Welcome to LeilõesBR Radar' : esc(acctLabel) + '\'s Page') + '</h2>' +
            '<p>' +
              (editable
                ? 'Add your first saved keyword search (like <b>relogio</b>, <b>prata</b>, or <b>porcelana</b>) to track matching lots, auction dates, prices, and new arrivals automatically.'
                : 'No saved searches on ' + esc(acctLabel) + '\'s page yet. Switch back to your own page or browse their Favorites when items are added.') +
            '</p>' +
            (editable
              ? '<button class="btn btn-primary" onclick="openSearchModal()">+ Create First Saved Search</button>'
              : '<button class="btn btn-primary" onclick="switchAccount(\'\')">← Back to My Page</button>') +
          '</div>';
        return;
      }

      if (state.items.length === 0) {
        var msg = state.view === "new"
          ? "You are all caught up! No unseen new items right now."
          : state.view === "favorites"
          ? "No favorite items yet. Click the heart on any item to save it here."
          : state.view === "price_drops"
          ? "No active price drops detected yet. When a tracked lot drops in price on a future sync, it will appear here."
          : (state.view === "hidden" || state.searchTab === "hidden")
          ? "No hidden items. Click the hide icon on any lot card to tuck it away here."
          : "No items match the current filter.";
        area.innerHTML = '<div class="empty-box"><h2>Nothing here</h2><p>' + esc(msg) + '</p></div>';
        return;
      }

      var cls = "grid" + (state.layout === "list" ? " list-mode" : "");
      area.innerHTML = '<div class="' + cls + '">' + state.items.map(renderCard).join("") + '</div>';
    }

    function renderCard(item) {
      var urg = formatUrgency(item.auction_at);
      var priceDeltaHtml = "";
      if (item.previous_price_cents && item.price_cents && item.previous_price_cents !== item.price_cents) {
        var down = item.price_cents < item.previous_price_cents;
        priceDeltaHtml = '<span class="tag ' + (down ? 'tag-down' : 'tag-up') + '">' +
          (down ? '↓ ' : '↑ ') + formatBRL(item.previous_price_cents) + '</span>';
      }

      var chips = (item.matched_searches || []).slice(0, 2).map(function(m) {
        return '<span class="match-chip" style="border-left:3px solid ' + esc(m.color) + '">' + esc(m.name) + '</span>';
      }).join("");

      var editable = canEditCurrentPage();
      var saveForViewerOnly = !editable;
      var favActive = saveForViewerOnly ? Boolean(item.viewer_is_favorite) : Boolean(item.is_favorite);
      var favTitle = saveForViewerOnly
        ? (favActive ? "Saved in your Favorites (click to remove)" : "Save to My Favorites")
        : "Toggle Favorite";
      var isHidden = Number(item.is_hidden || 0) === 1;
      var hideIcon = isHidden
        ? '↩'
        : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

      return '<article class="card' + (item.is_new ? ' is-new-card' : '') + '" onclick="openItemModal(\'' + esc(item.piece_id) + '\')">' +
        '<div class="card-img-wrap">' +
          '<img class="card-img" loading="lazy" src="' + esc(item.image_url) + '" alt="' + esc(item.title) + '" onerror="this.src=\'https://du2us4f94qfno.cloudfront.net/common/general/1.0.0/semfoto.gif\'" />' +
          '<div class="card-badges-tl">' +
            (item.is_new ? '<span class="tag tag-new">NEW</span>' : '') +
            (item.badge ? '<span class="tag tag-kind">' + esc(item.badge) + '</span>' : '') +
            priceDeltaHtml +
          '</div>' +
          '<div class="card-actions-tr">' +
            (editable
              ? '<button class="hide-btn' + (isHidden ? ' restore' : '') + '" title="' + (isHidden ? 'Restore item' : 'Not interested (Hide)') + '" onclick="toggleHidden(\'' + esc(item.piece_id) + '\', ' + (isHidden ? 'false' : 'true') + ', event)">' +
                  hideIcon +
                '</button>'
              : '') +
            '<button class="fav-btn' + (favActive ? (saveForViewerOnly ? ' active viewer-saved' : ' active') : '') + '" title="' + favTitle + '" onclick="toggleFavorite(\'' + esc(item.piece_id) + '\', event)">' +
              (favActive ? '♥' : '♡') +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-title" title="' + esc(item.title) + '">' + esc(item.title) + '</div>' +
          '<div class="card-price-row">' +
            '<span class="price-main">' + formatBRL(item.price_cents) + '</span>' +
            (item.previous_price_cents && item.previous_price_cents !== item.price_cents
              ? '<span class="price-prev">' + formatBRL(item.previous_price_cents) + '</span>' : '') +
            (item.max_bid_cents
              ? (function() {
                  var over = item.price_cents !== null && item.price_cents !== undefined && Number(item.price_cents) > Number(item.max_bid_cents);
                  return '<span class="budget-pill' + (over ? ' over' : '') + '" title="Your saved max bid target">' +
                    (over ? 'Over ' : '≤ ') + formatBRL(item.max_bid_cents) + '</span>';
                })()
              : '') +
          '</div>' +
          '<div class="card-meta">' +
            '<div class="meta-row">' +
              '<span>' + esc(item.auction_date_raw || (item.state_uf || "Date TBA")) + '</span>' +
              (urg.text ? '<span class="urgency-chip ' + urg.cls + '">' + esc(urg.text) + '</span>' : '') +
            '</div>' +
            '<div class="meta-row">' +
              '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(item.auction_house || "Auction House") + '</span>' +
              (item.notes ? '<span title="Has personal note">📝</span>' : '') +
            '</div>' +
          '</div>' +
          '<div class="card-footer">' +
            '<div class="match-chips">' + chips + '</div>' +
            '<a class="open-lot-link" href="' + esc(item.catalog_url) + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open Lot ↗</a>' +
          '</div>' +
        '</div>' +
      '</article>';
    }

    async function toggleHidden(pieceId, hide, event) {
      if (event) event.stopPropagation();
      var prevItems = state.items.slice();
      state.items = state.items.filter(function(x) { return x.piece_id !== pieceId; });
      renderItems();
      try {
        await api("/api/items/" + encodeURIComponent(pieceId) + "/hidden", {
          method: "PATCH",
          body: JSON.stringify({ is_hidden: Boolean(hide) })
        });
        toast(hide ? "Item hidden (not interested)" : "Item restored", false, "Undo", function() {
          toggleHidden(pieceId, !hide);
        });
        await bootstrap();
      } catch (err) {
        state.items = prevItems;
        renderItems();
        toast(err.message, true);
      }
    }

    async function toggleFavorite(pieceId, event) {
      if (event) event.stopPropagation();
      var item = state.items.find(function(x) { return x.piece_id === pieceId; });
      if (!item) return;
      var saveForViewer = !canEditCurrentPage();
      if (saveForViewer) {
        var nextV = !item.viewer_is_favorite;
        item.viewer_is_favorite = nextV ? 1 : 0;
        renderItems();
        try {
          await api("/api/items/" + encodeURIComponent(pieceId) + "/favorite", {
            method: "PATCH",
            account: state.me,
            body: JSON.stringify({ is_favorite: nextV })
          });
          toast(nextV ? "Saved to your Favorites" : "Removed from your Favorites");
        } catch (err) {
          toast(err.message, true);
          bootstrap();
        }
        return;
      }
      var next = !item.is_favorite;
      item.is_favorite = next ? 1 : 0;
      if (state.isOwnPage) item.viewer_is_favorite = item.is_favorite;
      state.summary.total_favorites = Math.max(0, (state.summary.total_favorites || 0) + (next ? 1 : -1));
      renderSidebar();
      renderItems();
      try {
        await api("/api/items/" + encodeURIComponent(pieceId) + "/favorite", {
          method: "PATCH",
          body: JSON.stringify({ is_favorite: next })
        });
      } catch (err) {
        toast(err.message, true);
        bootstrap();
      }
    }

    async function cloneCurrentSearch() {
      if (!state.searchId) return;
      var btn = document.getElementById("cloneSearchBtn");
      if (btn) btn.disabled = true;
      try {
        var res = await api("/api/searches/" + state.searchId + "/clone", {
          method: "POST",
          body: JSON.stringify({})
        });
        var srName = (res.search && res.search.name) || "search";
        toast('Copied "' + srName + '" to your page', false, "Go to Mine", function() {
          switchAccount("");
        });
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    function openItemModal(pieceId) {
      var idx = state.items.findIndex(function(x) { return x.piece_id === pieceId; });
      if (idx < 0) return;
      var item = state.items[idx];
      var editable = canEditCurrentPage();
      var saveForViewerOnly = !editable;
      var favActive = saveForViewerOnly ? Boolean(item.viewer_is_favorite) : Boolean(item.is_favorite);
      state.modalPieceId = item.piece_id;

      document.getElementById("imHeaderTitle").textContent = "Lot #" + item.piece_id;
      var counterEl = document.getElementById("imCounter");
      if (counterEl) counterEl.textContent = (idx + 1) + " / " + state.items.length;
      var prevBtn = document.getElementById("imPrevBtn");
      var nextBtn = document.getElementById("imNextBtn");
      if (prevBtn) prevBtn.disabled = idx <= 0;
      if (nextBtn) nextBtn.disabled = idx >= state.items.length - 1;

      var maxBidVal = item.max_bid_cents ? (item.max_bid_cents / 100).toFixed(0) : "";
      var urg = formatUrgency(item.auction_at);

      document.getElementById("imBody").innerHTML =
        '<div class="detail-layout">' +
          '<div class="detail-img-box">' +
            '<img src="' + esc(highResImg(item.image_url)) + '" alt="' + esc(item.title) + '" onerror="if(this.src!==\'' + esc(item.image_url) + '\'){this.src=\'' + esc(item.image_url) + '\'}" />' +
          '</div>' +
          '<div class="detail-info">' +
            '<div style="font-size:16px;font-weight:700;line-height:1.4;">' + esc(item.title) + '</div>' +
            '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">' +
              '<span style="font-size:24px;font-weight:800;color:var(--accent);">' + formatBRL(item.price_cents) + '</span>' +
              (item.previous_price_cents && item.previous_price_cents !== item.price_cents
                ? '<span class="price-prev">was ' + formatBRL(item.previous_price_cents) + '</span>' : '') +
              (urg.text ? '<span class="urgency-chip ' + urg.cls + '">' + esc(urg.text) + '</span>' : '') +
            '</div>' +
            '<div class="detail-kv">' +
              '<div class="detail-k">Auction Time</div><div>' + esc(item.auction_date_raw || "TBA") + '</div>' +
              '<div class="detail-k">State</div><div>' + esc(item.state_uf || "-") + '</div>' +
              '<div class="detail-k">Auctioneer</div><div>' +
                (item.auction_house_url
                  ? '<a href="' + esc(item.auction_house_url) + '" target="_blank" rel="noopener" style="color:var(--accent);">' + esc(item.auction_house || item.auction_house_url) + ' ↗</a>'
                  : esc(item.auction_house || "-")) +
              '</div>' +
              '<div class="detail-k">Piece / Auction</div><div>#' + esc(item.piece_id) + ' / #' + esc(item.auction_id) + '</div>' +
              '<div class="detail-k">First Seen</div><div>' + relativeTime(item.first_seen_at) + '</div>' +
            '</div>' +
            (editable
              ? '<div class="form-field">' +
                  '<label for="imMaxBid">My Max Bid (R$)</label>' +
                  '<input id="imMaxBid" type="number" min="0" class="input" value="' + esc(maxBidVal) + '" placeholder="Optional target max bid" />' +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="imNotes">Personal Notes</label>' +
                  '<textarea id="imNotes" rows="3" class="input" placeholder="Condition notes, shipping estimate...">' + esc(item.notes || "") + '</textarea>' +
                '</div>'
              : (item.notes ? '<div class="detail-kv"><div class="detail-k">Notes</div><div>' + esc(item.notes) + '</div></div>' : '')) +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
              (editable ? '<button class="btn btn-sm" onclick="saveItemNotes(\'' + esc(item.piece_id) + '\')">💾 Save Note</button>' : '') +
              '<button class="btn btn-sm" onclick="toggleFavorite(\'' + esc(item.piece_id) + '\'); openItemModal(\'' + esc(item.piece_id) + '\')">' +
                (saveForViewerOnly
                  ? (favActive ? '💔 Remove from My Favorites' : '❤️ Save to My Favorites')
                  : (favActive ? '💔 Unfavorite' : '❤️ Favorite')) +
              '</button>' +
              (editable ? '<button class="btn btn-sm" onclick="hideAndAdvance(\'' + esc(item.piece_id) + '\', ' + (item.is_hidden ? 'false' : 'true') + ')">' + (item.is_hidden ? '↩ Restore' : '🙈 Hide') + '</button>' : '') +
              (editable ? (item.is_new ? '<button class="btn btn-sm" onclick="markOneSeen(\'' + esc(item.piece_id) + '\', false)">✓ Mark Seen</button>' : '<button class="btn btn-sm" onclick="markOneSeen(\'' + esc(item.piece_id) + '\', true)">Mark New</button>') : '') +
              (item.auction_at ? '<button class="btn btn-sm" onclick="downloadIcs(\'' + esc(item.piece_id) + '\')">📅 Add to Calendar</button>' : '') +
              '<a class="btn btn-primary btn-sm" style="margin-left:auto;" href="' + esc(item.catalog_url) + '" target="_blank" rel="noopener">Open Lot on Site ↗</a>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-subtle);">Shortcuts: ← / → navigate · F ' + (saveForViewerOnly ? 'save to my favorites' : 'favorite') + (editable ? ' · H hide &amp; next' : '') + ' · O open lot</div>' +
          '</div>' +
        '</div>';

      document.getElementById("itemModal").classList.add("open");
    }

    function stepItemModal(delta) {
      if (!state.modalPieceId || state.items.length === 0) return;
      var idx = state.items.findIndex(function(x) { return x.piece_id === state.modalPieceId; });
      if (idx < 0) return;
      var nextIdx = idx + delta;
      if (nextIdx >= 0 && nextIdx < state.items.length) {
        openItemModal(state.items[nextIdx].piece_id);
      }
    }

    function hideAndAdvance(pieceId, hide) {
      var idx = state.items.findIndex(function(x) { return x.piece_id === pieceId; });
      var nextId = null;
      if (idx >= 0) {
        if (idx + 1 < state.items.length) nextId = state.items[idx + 1].piece_id;
        else if (idx - 1 >= 0) nextId = state.items[idx - 1].piece_id;
      }
      toggleHidden(pieceId, hide);
      if (nextId) openItemModal(nextId);
      else closeModal("itemModal");
    }

    function exportFavoritesCsv() {
      if (!state.items || state.items.length === 0) {
        toast("No favorite items to export", true);
        return;
      }
      function csvCell(v) {
        var s = String(v == null ? "" : v).replace(/\r?\n/g, " ");
        if (/[",]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
        return s;
      }
      var rows = [
        ["Piece ID", "Title", "Price (BRL)", "Previous Price (BRL)", "Max Bid (BRL)", "Auction Date", "State", "Auction House", "Notes", "Catalog URL"]
      ];
      state.items.forEach(function(it) {
        rows.push([
          it.piece_id,
          it.title,
          it.price_cents != null ? (Number(it.price_cents) / 100).toFixed(2) : "",
          it.previous_price_cents != null ? (Number(it.previous_price_cents) / 100).toFixed(2) : "",
          it.max_bid_cents != null ? (Number(it.max_bid_cents) / 100).toFixed(2) : "",
          it.auction_date_raw || "",
          it.state_uf || "",
          it.auction_house || "",
          it.notes || "",
          it.catalog_url || ""
        ]);
      });
      var csv = "\uFEFF" + rows.map(function(r) { return r.map(csvCell).join(","); }).join("\r\n");
      var blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "leiloesbr-favorites-" + new Date().toISOString().slice(0, 10) + ".csv";
      a.click();
      toast("Exported " + state.items.length + " favorite items to CSV");
    }

    async function saveItemNotes(pieceId) {
      var notes = document.getElementById("imNotes").value;
      var maxBidRaw = document.getElementById("imMaxBid").value.trim();
      var maxBidCents = maxBidRaw ? Math.round(Number(maxBidRaw) * 100) : null;
      try {
        await api("/api/items/" + encodeURIComponent(pieceId) + "/favorite", {
          method: "PATCH",
          body: JSON.stringify({ notes: notes, max_bid_cents: maxBidCents })
        });
        toast("Note saved");
        await loadItems();
      } catch (err) {
        toast(err.message, true);
      }
    }

    async function markOneSeen(pieceId, isNew) {
      try {
        await api("/api/items/" + encodeURIComponent(pieceId) + "/seen", {
          method: "POST",
          body: JSON.stringify({ is_new: isNew, search_id: state.searchId })
        });
        closeModal("itemModal");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function downloadIcs(pieceId) {
      var item = state.items.find(function(x) { return x.piece_id === pieceId; });
      if (!item || !item.auction_at) return;
      var start = new Date(item.auction_at);
      var end = new Date(start.getTime() + 60 * 60 * 1000);
      function icsDate(d) {
        return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
      }
      var ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//LeiloesBR Radar//EN",
        "BEGIN:VEVENT",
        "UID:lbr-" + item.piece_id + "@leiloesbr-radar",
        "DTSTAMP:" + icsDate(new Date()),
        "DTSTART:" + icsDate(start),
        "DTEND:" + icsDate(end),
        "SUMMARY:Auction: " + item.title.slice(0, 80).replace(/[\r\n]/g, " "),
        "DESCRIPTION:" + formatBRL(item.price_cents) + " - " + item.catalog_url,
        "URL:" + item.catalog_url,
        "END:VEVENT",
        "END:VCALENDAR"
      ].join("\r\n");
      var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "auction-lot-" + item.piece_id + ".ics";
      a.click();
    }

    function renderSwatches() {
      document.getElementById("sfSwatches").innerHTML = COLORS.map(function(c) {
        return '<button type="button" class="swatch' + (state.selectedColor === c ? ' selected' : '') + '" style="background:' + c + '" onclick="pickColor(\'' + c + '\')"></button>';
      }).join("");
    }
    function pickColor(c) {
      state.selectedColor = c;
      renderSwatches();
    }

    function openSearchModal(editId, event, defaultGroup) {
      if (event) event.stopPropagation();
      var sr = editId ? state.searches.find(function(x) { return x.id === editId; }) : null;
      document.getElementById("searchModalTitle").textContent = sr ? "Edit Saved Search" : "New Saved Search";
      document.getElementById("sfId").value = sr ? String(sr.id) : "";
      document.getElementById("sfKeyword").value = sr ? sr.keyword : "";
      document.getElementById("sfName").value = sr ? sr.name : "";
      document.getElementById("sfGroup").value = sr ? (sr.group_name || "") : (defaultGroup || "");
      var grpList = document.getElementById("sfGroupList");
      if (grpList) {
        grpList.innerHTML = (state.groups || []).map(function(g) {
          return '<option value="' + esc(g.name) + '">';
        }).join("");
      }
      document.getElementById("sfExclude").value = sr ? sr.exclude_terms : "";
      document.getElementById("sfUf").value = sr ? (sr.uf || "*") : "*";
      document.getElementById("sfSource").value = sr ? (sr.source || "andamento") : "andamento";
      document.getElementById("sfMinPrice").value = sr && sr.min_price != null ? sr.min_price : "";
      document.getElementById("sfMaxPrice").value = sr && sr.max_price != null ? sr.max_price : "";
      document.getElementById("sfSortMode").value = sr ? (sr.sort_mode || "1") : "1";
      document.getElementById("sfEnabled").checked = sr ? Number(sr.enabled) === 1 : true;
      document.getElementById("sfDeleteBtn").style.display = sr ? "inline-flex" : "none";
      document.getElementById("sfSubmitBtn").textContent = sr ? "Save Changes" : "Save & Scan Now";
      state.selectedColor = sr ? sr.color : COLORS[state.searches.length % COLORS.length];
      renderSwatches();
      document.getElementById("searchModal").classList.add("open");
    }

    function editCurrentSearch() {
      if (state.view === "group" && state.groupName) {
        renameGroupPrompt(state.groupName);
      } else if (state.searchId) {
        openSearchModal(state.searchId);
      }
    }

    async function saveSearchForm(e) {
      e.preventDefault();
      var id = document.getElementById("sfId").value;
      var payload = {
        keyword: document.getElementById("sfKeyword").value.trim(),
        name: document.getElementById("sfName").value.trim() || document.getElementById("sfKeyword").value.trim(),
        group_name: document.getElementById("sfGroup").value.trim(),
        exclude_terms: document.getElementById("sfExclude").value.trim(),
        uf: document.getElementById("sfUf").value,
        source: document.getElementById("sfSource").value,
        min_price: document.getElementById("sfMinPrice").value.trim() || null,
        max_price: document.getElementById("sfMaxPrice").value.trim() || null,
        sort_mode: document.getElementById("sfSortMode").value,
        enabled: document.getElementById("sfEnabled").checked,
        color: state.selectedColor
      };

      var btn = document.getElementById("sfSubmitBtn");
      btn.disabled = true;
      btn.textContent = id ? "Saving..." : "Scanning LeilõesBR...";
      try {
        if (id) {
          var upd = await api("/api/searches/" + id, { method: "PATCH", body: JSON.stringify(payload) });
          closeModal("searchModal");
          var pCnt = Number(upd.pruned_count || 0);
          toast(pCnt > 0 ? ("Saved search updated (removed " + pCnt + " excluded items)") : "Saved search updated");
          await bootstrap();
        } else {
          var res = await api("/api/searches", { method: "POST", body: JSON.stringify(payload) });
          closeModal("searchModal");
          toast("Scanned " + (res.sync?.fetched_count || 0) + " items");
          await bootstrap();
          if (res.search?.id) selectSearch(res.search.id);
        }
      } catch (err) {
        toast(err.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = id ? "Save Changes" : "Save & Scan Now";
      }
    }

    async function deleteSearchFromModal() {
      var id = document.getElementById("sfId").value;
      if (!id || !confirm("Delete this saved search? Favorited items will be kept.")) return;
      try {
        await api("/api/searches/" + id, { method: "DELETE" });
        closeModal("searchModal");
        toast("Saved search deleted");
        if (state.searchId === Number(id)) state.view = "new";
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    async function refreshOneSearch(id, event) {
      if (event) event.stopPropagation();
      try {
        toast("Refreshing search...");
        var res = await api("/api/searches/" + id + "/refresh", { method: "POST" });
        toast("Synced " + res.fetched_count + " lots (+" + res.new_count + " new)");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function refreshCurrentSearch() {
      if (state.view === "group" && state.groupName) {
        var groupTargets = state.searches.filter(function(s) {
          return String(s.group_name || "").trim() === state.groupName;
        });
        refreshSearchList(groupTargets, state.groupName);
      } else if (state.searchId) {
        refreshOneSearch(state.searchId);
      }
    }

    async function refreshSearchList(targets, labelPrefix) {
      if (state.refreshing || !targets || targets.length === 0) return;
      state.refreshing = true;
      var btn = document.getElementById("refreshAllBtn");
      var wrap = document.getElementById("refreshProgressWrap");
      var lbl = document.getElementById("refreshProgressLabel");
      var fill = document.getElementById("refreshProgressFill");
      btn.disabled = true;
      wrap.classList.add("active");

      var totalNew = 0;
      for (var i = 0; i < targets.length; i++) {
        var sr = targets[i];
        lbl.textContent = "Refreshing " + (i + 1) + "/" + targets.length + ": " + sr.name;
        fill.style.width = Math.round(((i) / targets.length) * 100) + "%";
        try {
          var res = await api("/api/searches/" + sr.id + "/refresh?force=1", { method: "POST" });
          totalNew += res.new_count || 0;
        } catch (err) {
          toast(sr.name + ": " + err.message, true);
        }
      }

      fill.style.width = "100%";
      toast((labelPrefix ? (labelPrefix + " refreshed") : "All searches refreshed") + " (+" + totalNew + " new items)");
      setTimeout(function() {
        wrap.classList.remove("active");
        fill.style.width = "0%";
      }, 600);
      btn.disabled = false;
      state.refreshing = false;
      await bootstrap();
    }

    async function refreshAllSearches() {
      if (state.refreshing || state.searches.length === 0) return;
      var targets = state.searches.filter(function(s) { return Number(s.enabled) === 1; });
      if (targets.length === 0) targets = state.searches;
      await refreshSearchList(targets, "");
    }

    async function markCurrentSeen() {
      try {
        if (state.view === "group" && state.groupName) {
          await api("/api/groups/mark-seen", { method: "POST", body: JSON.stringify({ group: state.groupName }) });
        } else if (state.view === "search" && state.searchId) {
          await api("/api/searches/" + state.searchId + "/mark-seen", { method: "POST" });
        } else {
          await api("/api/items/mark-all-seen", { method: "POST" });
        }
        toast("Marked all as seen");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    function renderSettingsQuota(q) {
      var el = document.getElementById("stQuotaCard");
      if (!el) return;
      var u = (q && q.usage) || {};
      var l = (q && q.limits) || {};
      var r = (q && q.db_rows) || {};
      el.innerHTML =
        '<div style="font-weight:700;margin-bottom:6px;">Cloudflare Free-Tier Guard (UTC today)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 12px;color:var(--text-muted);">' +
          '<div>D1 Writes: <b>' + (u.rows_written || 0) + '</b> / ' + (l.max_daily_d1_writes || 55000) + '</div>' +
          '<div>D1 Reads: <b>' + (u.rows_read || 0) + '</b> / ' + (l.max_daily_d1_reads || 2500000) + '</div>' +
          '<div>Scrapes: <b>' + (u.scrape_runs || 0) + '</b> / ' + (l.max_daily_scrapes || 180) + '</div>' +
          '<div>API Calls: <b>' + (u.api_requests || 0) + '</b> / ' + (l.max_daily_api_requests || 6000) + '</div>' +
          '<div>Searches: <b>' + (r.searches != null ? r.searches : state.searches.length) + '</b> / ' + (l.max_saved_searches || 50) + '</div>' +
          '<div>Stored Items: <b>' + (r.items != null ? r.items : '-') + '</b> / ' + (l.max_stored_items || 6000) + '</div>' +
        '</div>';
    }

    function openSettingsModal() {
      var dnEl = document.getElementById("stDisplayName");
      if (dnEl) dnEl.value = state.settings.my_display_name || "";
      document.getElementById("stAutoEnabled").checked = state.settings.auto_sync_enabled === "true";
      document.getElementById("stInterval").value = state.settings.refresh_interval_hours || "4";
      document.getElementById("stPerFetch").value = state.settings.items_per_fetch || "84";
      var platSel = document.getElementById("stPlatform");
      if (platSel) {
        platSel.value = localStorage.getItem("lbr_platform") || "auto";
      }
      var platHint = document.getElementById("stPlatformHint");
      if (platHint) {
        var det = detectPlatform();
        var detLabel = det === "apple" ? "macOS / iOS (Liquid Glass)" : det === "android" ? "Android (Material You)" : "Windows 11 (Fluent)";
        platHint.textContent = "Detected OS: " + detLabel;
      }
      var thSel = document.getElementById("stTheme");
      if (thSel) {
        thSel.value = getThemeMode();
      }
      var instBtn = document.getElementById("stInstallBtn");
      var instHint = document.getElementById("stInstallHint");
      var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || Boolean(window.navigator.standalone);
      if (instBtn) instBtn.style.display = (!isStandalone && deferredInstallPrompt) ? "inline-flex" : "none";
      if (instHint) {
        if (isStandalone) instHint.textContent = "Installed and running in standalone app mode.";
        else if (isAppleMobileDevice()) instHint.textContent = "On iPhone/iPad: tap Share (↑) → Add to Home Screen in Safari.";
        else if (deferredInstallPrompt) instHint.textContent = "Ready to install directly as an app on this device.";
        else instHint.textContent = "Use your browser menu (Install App / Add to Home Screen) to install.";
      }
      document.getElementById("stPasscode").value = "";
      document.getElementById("stClearPasscode").checked = false;
      document.getElementById("stLastCronInfo").textContent = state.settings.last_cron_at
        ? "Last automatic Cron check: " + relativeTime(state.settings.last_cron_at) + " (" + (state.settings.last_cron_summary || "ok") + ")"
        : "Automatic Cron runs every 15 minutes to check due searches.";
      renderSettingsQuota(state.quota);
      document.getElementById("settingsModal").classList.add("open");
      api("/api/usage").then(function(u) {
        if (u && u.ok) {
          state.quota = u;
          renderSettingsQuota(u);
        }
      }).catch(function() {});
    }

    async function saveSettingsForm(e) {
      e.preventDefault();
      var platSel = document.getElementById("stPlatform");
      if (platSel) {
        localStorage.setItem("lbr_platform", platSel.value);
        applyPlatform(platSel.value);
      }
      var thSel = document.getElementById("stTheme");
      if (thSel) {
        applyThemeMode(thSel.value);
      }
      var payload = {
        display_name: (document.getElementById("stDisplayName") || {}).value || "",
        auto_sync_enabled: document.getElementById("stAutoEnabled").checked,
        refresh_interval_hours: document.getElementById("stInterval").value,
        items_per_fetch: document.getElementById("stPerFetch").value
      };
      var pass = document.getElementById("stPasscode").value;
      if (document.getElementById("stClearPasscode").checked) {
        payload.clear_passcode = true;
      } else if (pass) {
        payload.new_passcode = pass;
      }
      try {
        await api("/api/settings", { method: "PATCH", body: JSON.stringify(payload) });
        if (payload.clear_passcode) {
          state.passcode = "";
          localStorage.removeItem("lbr_passcode");
        } else if (pass) {
          state.passcode = pass;
          localStorage.setItem("lbr_passcode", pass);
        }
        closeModal("settingsModal");
        toast("Settings saved");
        await bootstrap();
      } catch (err) {
        toast(err.message, true);
      }
    }

    async function openLogsModal() {
      document.getElementById("logsModal").classList.add("open");
      document.getElementById("logsBody").innerHTML = "Loading...";
      try {
        var data = await api("/api/sync-logs");
        var logs = data.logs || [];
        if (logs.length === 0) {
          document.getElementById("logsBody").innerHTML = "<p>No sync runs recorded yet.</p>";
          return;
        }
        document.getElementById("logsBody").innerHTML =
          '<table class="log-table"><thead><tr><th>When</th><th>Trigger</th><th>Search</th><th>Fetched</th><th>New</th><th>Price Δ</th><th>Status</th></tr></thead><tbody>' +
          logs.map(function(l) {
            return '<tr>' +
              '<td>' + relativeTime(l.created_at) + '</td>' +
              '<td>' + esc(l.trigger_type) + '</td>' +
              '<td>' + esc(l.search_name || "-") + '</td>' +
              '<td>' + l.fetched_count + '</td>' +
              '<td>' + (l.new_count > 0 ? '<b style="color:var(--accent)">+' + l.new_count + '</b>' : '0') + '</td>' +
              '<td>' + (l.price_changes || 0) + '</td>' +
              '<td>' + (l.status === "ok" ? "✅ " + l.duration_ms + "ms" : '<span style="color:var(--danger)" title="' + esc(l.error_message) + '">❌ Error</span>') + '</td>' +
            '</tr>';
          }).join("") +
          '</tbody></table>';
      } catch (err) {
        document.getElementById("logsBody").innerHTML = '<p style="color:var(--danger)">' + esc(err.message) + '</p>';
      }
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove("open");
      if (id === "itemModal") state.modalPieceId = null;
    }

    document.querySelectorAll(".modal-backdrop").forEach(function(el) {
      el.addEventListener("click", function(e) {
        if (e.target === el && el.id !== "lockModal") {
          el.classList.remove("open");
          if (el.id === "itemModal") state.modalPieceId = null;
        }
      });
    });

    document.addEventListener("keydown", function(e) {
      var tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
      var typing = tag === "input" || tag === "textarea" || tag === "select";
      if (e.key === "Escape") {
        ["searchModal", "groupModal", "itemModal", "settingsModal", "displayNameModal", "logsModal"].forEach(closeModal);
        return;
      }
      if (typing) return;

      var itemModalOpen = document.getElementById("itemModal").classList.contains("open");
      if (itemModalOpen && state.modalPieceId) {
        if (e.key === "ArrowLeft" || e.key === "k") {
          e.preventDefault();
          stepItemModal(-1);
          return;
        } else if (e.key === "ArrowRight" || e.key === "j") {
          e.preventDefault();
          stepItemModal(1);
          return;
        } else if (e.key === "f") {
          e.preventDefault();
          toggleFavorite(state.modalPieceId);
          openItemModal(state.modalPieceId);
          return;
        } else if (e.key === "h") {
          if (!canEditCurrentPage()) return;
          e.preventDefault();
          var curItem = state.items.find(function(x) { return x.piece_id === state.modalPieceId; });
          hideAndAdvance(state.modalPieceId, !(curItem && Number(curItem.is_hidden || 0) === 1));
          return;
        } else if (e.key === "o") {
          e.preventDefault();
          var openIt = state.items.find(function(x) { return x.piece_id === state.modalPieceId; });
          if (openIt && openIt.catalog_url) window.open(openIt.catalog_url, "_blank", "noopener");
          return;
        }
      }

      if (e.key === "/") {
        e.preventDefault();
        document.getElementById("filterQuery").focus();
      } else if (e.key === "n") {
        if (!canEditCurrentPage()) return;
        e.preventDefault();
        openSearchModal();
      } else if (e.key === "r") {
        if (!canEditCurrentPage()) return;
        e.preventDefault();
        if (state.view === "search" && state.searchId) refreshCurrentSearch();
        else refreshAllSearches();
      }
    });

    initTheme();
    initPlatform();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(function() {});
    }
    document.getElementById("layoutToggleBtn").textContent = state.layout === "grid" ? "⊞ Grid" : "☰ List";
    bootstrap();
  </script>
</body>
</html>`;
}
