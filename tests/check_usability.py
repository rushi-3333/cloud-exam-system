"""Run with Python Playwright and Chromium. Set BASE_URL to test a local build."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("BASE_URL", "https://cloud-exam-system.vercel.app").rstrip("/") + "/login"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(10000)
    page.goto(url, wait_until="domcontentloaded", timeout=90000)
    password = page.locator('input[type=password]').first
    password.fill("test value")
    toggle = page.get_by_role("button", name="Show password", exact=True)
    assert toggle.count() == 1, "Password control must have an accessible name"
    toggle.click()
    page.get_by_role("button", name="Hide password", exact=True).click()
    assert password.input_value() == "test value"
    assert page.url == url
    page.get_by_text("Forgot password?", exact=True).click()
    expect(page.get_by_text("Email recovery is unavailable.", exact=False)).to_be_visible()
    browser.close()
