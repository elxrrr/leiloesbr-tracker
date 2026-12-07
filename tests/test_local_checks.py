import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def check_js_syntax(code: str, label: str) -> None:
    proc = subprocess.run(
        [
            "osascript",
            "-l",
            "JavaScript",
            "-e",
            "function run(argv) { new Function(argv[0]); return 'OK'; }",
            code,
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0 or proc.stdout.strip() != "OK":
        raise AssertionError(f"{label} JS syntax error: {proc.stderr} {proc.stdout}")


class TestLocalWorkerChecks(unittest.TestCase):
    def test_worker_module_and_ui_inline_js_syntax(self):
        for fname in [
            "worker/src/scraper.js",
            "worker/src/db.js",
            "worker/src/icons.js",
            "worker/src/index.js",
            "worker/src/ui.js",
        ]:
            raw = (ROOT / fname).read_text(encoding="utf-8")
            stripped = re.sub(
                r"^import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", raw, flags=re.M
            )
            stripped = re.sub(
                r"\bexport\s+(default|const|async\s+function|function)\b",
                r"\1",
                stripped,
            )
            stripped = re.sub(r"^\s*default\s*\{", "var _def = {", stripped, flags=re.M)
            check_js_syntax(stripped, fname)

        ui_raw = (ROOT / "worker/src/ui.js").read_text(encoding="utf-8")
        m = re.search(
            r"export function renderAppHtml\(\)\s*\{\s*return String\.raw`([\s\S]*?)`;\s*\}",
            ui_raw,
        )
        self.assertIsNotNone(m, "renderAppHtml template literal missing")
        scripts = re.findall(r"<script>([\s\S]*?)</script>", m.group(1))
        self.assertGreaterEqual(len(scripts), 2)
        for idx, script in enumerate(scripts):
            check_js_syntax(script, f"ui.js inline <script>[{idx}]")

        icons_src = (ROOT / "worker/src/icons.js").read_text(encoding="utf-8")
        for marker in ("renderRadarPng", "IHDR", "IDAT", "IEND", "CompressionStream"):
            self.assertIn(marker, icons_src)

    def test_schema_quota_groups_and_hide_markers(self):
        schema = (ROOT / "worker/schema.sql").read_text(encoding="utf-8")
        self.assertIn("group_name TEXT NOT NULL DEFAULT ''", schema)
        self.assertIn("account_email TEXT NOT NULL DEFAULT ''", schema)
        self.assertIn("CREATE TABLE IF NOT EXISTS user_items", schema)
        self.assertIn("is_hidden INTEGER NOT NULL DEFAULT 0", schema)
        self.assertIn("hidden_at TEXT", schema)
        self.assertIn("idx_items_hidden", schema)
        self.assertIn("idx_user_items_fav", schema)
        self.assertIn("CREATE TABLE IF NOT EXISTS daily_quota", schema)

        db_src = (ROOT / "worker/src/db.js").read_text(encoding="utf-8")
        for marker in (
            "MAX_DAILY_D1_WRITES = 55000",
            "MAX_DAILY_D1_READS = 2500000",
            "MAX_DAILY_SCRAPES = 180",
            "pruneExcludedItemsForSearch",
            "createGroup",
            "listGroupsWithCounts",
            "customGroupsKey",
            "getAccountsOverview",
            "cloneSearchToAccount",
            "updateItemHidden",
            "total_hidden",
            "maxPrice",
        ):
            self.assertIn(marker, db_src)
        self.assertNotIn("total_price_drops", db_src)
        self.assertNotIn("price_drops", db_src)

        index_src = (ROOT / "worker/src/index.js").read_text(encoding="utf-8")
        for marker in (
            "/api/usage",
            "/api/groups",
            "/api/groups/mark-seen",
            "/api/items/",
            "/hidden",
            "/clone",
            "X-Radar-Account",
            "resolveTargetAccount",
            "max_price",
            "checkAccessAuth",
            "ALLOWED_EMAILS",
            "renderRadarPng",
        ):
            self.assertIn(marker, index_src)

        ui_src = (ROOT / "worker/src/ui.js").read_text(encoding="utf-8")
        for marker in (
            "toggleGroupCollapseEnc",
            "openGroupModal",
            "onGroupDrop",
            "moveSearchToGroup",
            "ungroupDropzone",
            "toggleHidden",
            "selectView('hidden')",
            "setSearchTab('hidden')",
            "stQuotaCard",
            "--header-h",
            "data-platform",
            "stepItemModal",
            "exportFavoritesCsv",
            "accountSwitcher",
            "viewingBanner",
            "switchAccount",
            "cloneCurrentSearch",
            "X-Radar-Account",
            "--subbar-h",
            "displayNameModal",
            "openDisplayNameModal",
            "saveDisplayNameForm",
            "account-edit-btn",
            "color-scheme",
            "apple-touch-icon.png",
            "icon-192.png",
            "icon-512.png",
            'crossorigin="use-credentials"',
            "/sw.js",
            "renderServiceWorkerJs",
            "sidebarBackdrop",
            "viewport-fit=cover",
            "stTheme",
            "#1c1c1e",
            'apple-mobile-web-app-status-bar-style" content="black-translucent"',
            'id="themeColorMeta"',
            "lbr_theme_mode",
            "pwa-standalone",
            "safe-area-inset-left",
            "visibilitychange",
            "topbar.scrolled",
            "min-height: 100lvh",
            ".toast-wrap:empty",
            "rgba(24, 24, 28, 0.80)",
            "tb.parentElement.insertBefore(cr, tb.nextSibling)",
        ):
            self.assertIn(marker, ui_src)
        self.assertNotIn("rgba(10, 132, 255, 0.22)", ui_src)
        self.assertNotIn("price_drops", ui_src)
        self.assertNotIn('<meta name="theme-color" content="#f2f2f7" media=', ui_src)
        self.assertNotIn('data-platform="windows"', ui_src)
        self.assertNotIn('data-platform="android"', ui_src)
        self.assertNotIn('id="stPlatform"', ui_src)


if __name__ == "__main__":
    unittest.main()
