"""Run after npm run build with Python Playwright and Chromium installed.
python tests/test_login.py  (set CHROMIUM_PATH for a system browser)
"""
import os
import unittest
from pathlib import Path

from playwright.sync_api import sync_playwright


class LoginTest(unittest.TestCase):
    def test_late_anonymous_session_does_not_replace_login(self):
        dist = Path(__file__).resolve().parents[1] / "dist"
        self.assertTrue((dist / "index.html").exists(), "Run npm run build first")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
            page = browser.new_page()
            page.set_default_timeout(6000)
            pending = []
            profile = {"id": "student-id", "role": "student", "email": "student@example.invalid"}

            def serve(route):
                url = route.request.url
                if not url.startswith("https://app.test/"):
                    return route.abort()
                if url.endswith("/api/data"):
                    data = route.request.post_data_json
                    if data.get("action") == "session":
                        pending.append(route)
                        return
                    if data.get("action") == "login":
                        return route.fulfill(json={"data": {"session": {"user": profile}}})
                    rows = [profile] if data.get("table") in ("profiles", "user_roles") else []
                    return route.fulfill(json={"data": rows, "count": len(rows)})
                path = dist / url.removeprefix("https://app.test/").split("?")[0]
                return route.fulfill(path=path if path.is_file() else dist / "index.html")

            page.route("**/*", serve)
            page.goto("https://app.test/login", wait_until="domcontentloaded")
            page.fill("#email", profile["email"])
            page.fill("#password", "test-only-password")
            page.click("form button[type=submit]")
            dashboard = "https://app.test/student/dashboard"
            page.wait_for_url(dashboard)
            self.assertTrue(pending)
            for route in pending:
                route.fulfill(json={"data": {"session": None}})
            # Wait until the late fetch and React's navigation effects have settled.
            page.wait_for_load_state("networkidle")
            self.assertEqual(page.url, dashboard)
            browser.close()


if __name__ == "__main__":
    unittest.main()
