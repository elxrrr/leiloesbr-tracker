import json
import os
import re
import subprocess
import unittest
import urllib.error
import urllib.parse
import urllib.request

BASE_URL = os.environ.get("LEILOESBR_BASE_URL", "http://127.0.0.1:8787")
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def http_request(path, method="GET", body=None, headers=None):
    url = f"{BASE_URL}{path}"
    req_headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, dict(resp.headers), raw
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        return exc.code, dict(exc.headers), raw


class TestLiveLeiloesBrRadar(unittest.TestCase):
    def test_01_static_ui_and_health(self):
        status, _, html = http_request("/")
        self.assertEqual(status, 200)
        self.assertIn("LeilõesBR Radar", html)
        self.assertIn("New Arrivals", html)
        self.assertIn("Favorites", html)
        self.assertIn("toggleGroupCollapseEnc", html)
        self.assertIn("Cloudflare Free-Tier Guard", html)
        self.assertIn(r"openItemModal(\'", html)
        self.assertIn(r'.replace(/\.\d{3}Z$/, "Z")', html)
        self.assertIn(r'.replace(/[\r\n]/g, " ")', html)
        self.assertIn(r'].join("\r\n");', html)

        script_match = re.search(r"<script>(.*?)</script>", html, re.S)
        self.assertIsNotNone(script_match, "Expected inline <script> block in / HTML")
        js_code = script_match.group(1)
        proc = subprocess.run(
            [
                "osascript",
                "-l",
                "JavaScript",
                "-e",
                "function run(argv) { new Function(argv[0]); return 'OK'; }",
                js_code,
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(
            proc.returncode,
            0,
            f"Live UI <script> syntax check failed: {proc.stderr} {proc.stdout}",
        )
        self.assertEqual(proc.stdout.strip(), "OK")

        status, _, svg = http_request("/favicon.svg")
        self.assertEqual(status, 200)
        self.assertIn("<svg", svg)

        status, _, manifest_raw = http_request("/manifest.webmanifest")
        self.assertEqual(status, 200)
        manifest = json.loads(manifest_raw)
        self.assertEqual(manifest["short_name"], "LeilõesBR")

        status, _, health_raw = http_request("/api/health")
        self.assertEqual(status, 200)
        health = json.loads(health_raw)
        self.assertTrue(health["ok"])
        self.assertEqual(health["service"], "leiloesbr-tracker")

        # Free-tier quota endpoint & payload size guard
        status, _, usage_raw = http_request("/api/usage")
        self.assertEqual(status, 200)
        usage = json.loads(usage_raw)
        self.assertTrue(usage["ok"])
        self.assertEqual(usage["limits"]["max_daily_d1_writes"], 55000)
        self.assertEqual(usage["limits"]["max_daily_d1_reads"], 2500000)
        self.assertEqual(usage["limits"]["max_daily_scrapes"], 180)
        self.assertEqual(usage["limits"]["max_daily_api_requests"], 6000)
        self.assertEqual(usage["limits"]["max_saved_searches"], 50)
        self.assertEqual(usage["limits"]["max_stored_items"], 6000)

        oversized_status, _, _ = http_request(
            "/api/searches",
            method="POST",
            body={"keyword": "x" * 20000},
        )
        self.assertEqual(oversized_status, 413)

    def test_02_end_to_end_search_groups_prune_favorite_cleanup(self):
        created_search_id = None
        favorited_piece_id = None

        status, _, init_boot_raw = http_request("/api/bootstrap")
        self.assertEqual(status, 200)
        init_boot = json.loads(init_boot_raw)
        initial_ids = {s["id"] for s in init_boot["searches"]}
        initial_favs = init_boot["summary"]["total_favorites"]

        try:
            # 1. Create a real saved search inside a group and trigger live baseline scrape
            status, _, create_raw = http_request(
                "/api/searches",
                method="POST",
                body={
                    "keyword": "relogio",
                    "name": "Watches Test",
                    "group_name": "__E2E_GROUP__",
                    "exclude_terms": "sucata",
                    "uf": "*",
                    "source": "andamento",
                    "sort_mode": "1",
                    "color": "#2563eb",
                    "enabled": True,
                },
            )
            self.assertEqual(status, 201, f"Create failed: {create_raw}")
            created_data = json.loads(create_raw)
            search = created_data["search"]
            sync = created_data["sync"]
            created_search_id = search["id"]

            self.assertTrue(sync["ok"], f"Live scrape failed: {sync}")
            self.assertGreater(sync["fetched_count"], 0, "Expected >0 live items scraped")
            self.assertTrue(sync["initialized"])
            self.assertEqual(search["group_name"], "__E2E_GROUP__")

            # Verify group shows in bootstrap and group items endpoint works
            status, _, grp_boot_raw = http_request("/api/bootstrap")
            self.assertEqual(status, 200)
            grp_boot = json.loads(grp_boot_raw)
            grp_names = [g["name"] for g in grp_boot.get("groups", [])]
            self.assertIn("__E2E_GROUP__", grp_names)

            status, _, grp_items_raw = http_request(
                "/api/items?view=group&group=" + urllib.parse.quote("__E2E_GROUP__") + "&tab=active"
            )
            self.assertEqual(status, 200)
            grp_items = json.loads(grp_items_raw)["items"]
            self.assertGreater(len(grp_items), 0)

            # Rename group & restore cleanly
            status, _, _ = http_request(
                "/api/groups",
                method="PATCH",
                body={"old_name": "__E2E_GROUP__", "new_name": "__E2E_GROUP_2__"},
            )
            self.assertEqual(status, 200)

            # 2. Query active items for this saved search
            status, _, items_raw = http_request(
                f"/api/items?view=search&search_id={created_search_id}&tab=active"
            )
            self.assertEqual(status, 200)
            items = json.loads(items_raw)["items"]
            self.assertGreater(len(items), 1)

            first_item = items[0]
            self.assertTrue(first_item["piece_id"])
            self.assertTrue(first_item["title"])
            self.assertIn("abre_catalogo.asp", first_item["catalog_url"])
            favorited_piece_id = first_item["piece_id"]

            # 3. Favorite item + attach notes and max_bid_cents
            status, _, fav_raw = http_request(
                f"/api/items/{urllib.parse.quote(favorited_piece_id)}/favorite",
                method="PATCH",
                body={
                    "is_favorite": True,
                    "notes": "E2E smoke note",
                    "max_bid_cents": 75000,
                },
            )
            self.assertEqual(status, 200, f"Favorite failed: {fav_raw}")
            fav_item = json.loads(fav_raw)["item"]
            self.assertEqual(fav_item["is_favorite"], 1)
            self.assertEqual(fav_item["notes"], "E2E smoke note")
            self.assertEqual(fav_item["max_bid_cents"], 75000)

            # Confirm it appears in /api/items?view=favorites
            status, _, favs_list_raw = http_request("/api/items?view=favorites")
            self.assertEqual(status, 200)
            fav_ids = [it["piece_id"] for it in json.loads(favs_list_raw)["items"]]
            self.assertIn(favorited_piece_id, fav_ids)

            # 4. Toggle item seen state -> mark new, then mark search seen
            status, _, _ = http_request(
                f"/api/items/{urllib.parse.quote(favorited_piece_id)}/seen",
                method="POST",
                body={"is_new": True, "search_id": created_search_id},
            )
            self.assertEqual(status, 200)

            status, _, new_list_raw = http_request(
                f"/api/items?view=search&search_id={created_search_id}&tab=new"
            )
            self.assertEqual(status, 200)
            new_ids = [it["piece_id"] for it in json.loads(new_list_raw)["items"]]
            self.assertIn(favorited_piece_id, new_ids)

            status, _, _ = http_request(
                f"/api/searches/{created_search_id}/mark-seen",
                method="POST",
            )
            self.assertEqual(status, 200)

            # 5. Cooldown check (429) then forced manual refresh (200)
            status_cool, _, _ = http_request(
                f"/api/searches/{created_search_id}/refresh",
                method="POST",
            )
            self.assertEqual(status_cool, 429)

            status_force, _, force_raw = http_request(
                f"/api/searches/{created_search_id}/refresh?force=1",
                method="POST",
            )
            self.assertEqual(status_force, 200, f"Forced refresh failed: {force_raw}")
            force_data = json.loads(force_raw)
            self.assertTrue(force_data["ok"])
            self.assertGreater(force_data["fetched_count"], 0)

            # 6. Edit search metadata + test immediate exclude-word pruning
            # Pick a word from the 2nd item's title that won't match every single item
            words = [w for w in re.findall(r"[A-Za-z0-9]{4,}", items[1]["title"]) if w.lower() != "relogio"]
            prune_term = words[0] if words else "quartzo"
            status, _, patch_raw = http_request(
                f"/api/searches/{created_search_id}",
                method="PATCH",
                body={"name": "Watches Edited", "exclude_terms": f"sucata, {prune_term}"},
            )
            self.assertEqual(status, 200)
            patch_data = json.loads(patch_raw)
            self.assertEqual(patch_data["search"]["name"], "Watches Edited")
            self.assertGreater(patch_data["pruned_count"], 0, "Expected exclude_terms edit to prune stored items immediately")

            # Verify daily_quota recorded activity
            status, _, usage2_raw = http_request("/api/usage")
            self.assertEqual(status, 200)
            usage2 = json.loads(usage2_raw)["usage"]
            self.assertGreater(usage2["api_requests"], 0)
            self.assertGreater(usage2["scrape_runs"], 0)
            self.assertGreater(usage2["rows_written"], 0)
            self.assertGreater(usage2["rows_read"], 0)

            # 7. Sync logs and settings update round-trip
            status, _, logs_raw = http_request("/api/sync-logs")
            self.assertEqual(status, 200)
            self.assertGreater(len(json.loads(logs_raw)["logs"]), 0)

            status, _, _ = http_request(
                "/api/settings",
                method="PATCH",
                body={"refresh_interval_hours": "4", "auto_sync_enabled": True},
            )
            self.assertEqual(status, 200)

        finally:
            if favorited_piece_id is not None:
                http_request(
                    f"/api/items/{urllib.parse.quote(favorited_piece_id)}/favorite",
                    method="PATCH",
                    body={"is_favorite": False, "notes": "", "max_bid_cents": None},
                )
            if created_search_id is not None:
                http_request(f"/api/searches/{created_search_id}", method="DELETE")

        # Verify pre-existing user data is completely preserved
        status, _, boot_raw = http_request("/api/bootstrap")
        self.assertEqual(status, 200)
        boot = json.loads(boot_raw)
        self.assertEqual({s["id"] for s in boot["searches"]}, initial_ids)
        self.assertEqual(boot["summary"]["total_favorites"], initial_favs)


if __name__ == "__main__":
    unittest.main()
