"""Port of e2e/specs/concurrency.spec.ts to Selenium WebDriver (Python).

Selenium, like Playwright and unlike Cypress, can drive two independent browsers, so both
drivers here are real browsers. Waiting is explicit (WebDriverWait); there are no sleeps.
"""

import os
import subprocess
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import requests
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3005")
REPO = Path(__file__).resolve().parents[2]
PASSWORD = "Password123!"


def login(email: str) -> requests.Response:
    r = requests.post(f"{BASE}/api/auth/login", json={"email": email, "password": PASSWORD}, timeout=10)
    r.raise_for_status()
    return r


def browser_as(email: str) -> webdriver.Chrome:
    opts = webdriver.ChromeOptions()
    opts.add_argument("--headless=new")
    opts.add_argument("--window-size=1280,900")
    driver = webdriver.Chrome(options=opts)
    session = login(email).cookies["fleet_session"]
    driver.get(BASE)  # a cookie can only be set for the current origin
    driver.add_cookie({"name": "fleet_session", "value": session, "path": "/", "httpOnly": True})
    return driver


def accept_button(driver: webdriver.Chrome, reference: str):
    xpath = f"//article[.//a[normalize-space()='{reference}']]//button[normalize-space()='Accept ride']"
    return WebDriverWait(driver, 20).until(EC.element_to_be_clickable((By.XPATH, xpath)))


@pytest.fixture(autouse=True)
def fresh_database():
    subprocess.run(["npx", "tsx", "api-contract/reset-db.ts"], cwd=REPO, check=True)


def test_two_drivers_accept_at_once_exactly_one_wins():
    token = login("priya@meridianfleet.test").json()["token"]
    pickup = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    ride = requests.post(
        f"{BASE}/api/rides",
        headers={"Authorization": f"Bearer {token}"},
        json={"pickupAddress": "Bandra Kurla Complex, Mumbai", "destinationAddress": "Chhatrapati Shivaji Airport T2", "requestedAt": pickup},
        timeout=10,
    ).json()["ride"]

    rahul, sunita = browser_as("rahul@meridianfleet.test"), browser_as("sunita@meridianfleet.test")
    try:
        for d in (rahul, sunita):
            d.get(f"{BASE}/driver")
        buttons = [accept_button(d, ride["reference"]) for d in (rahul, sunita)]
        # WebDriver calls block, so the two clicks are sent from two threads at once.
        go = threading.Barrier(2)

        def click(button):
            go.wait()
            button.click()

        threads = [threading.Thread(target=click, args=(b,)) for b in buttons]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        admin = login("admin@meridianfleet.test").json()["token"]

        def assigned(_driver):
            r = requests.get(f"{BASE}/api/rides/{ride['id']}", headers={"Authorization": f"Bearer {admin}"}, timeout=10)
            current = r.json()["ride"]
            return current if current["status"] == "ACCEPTED" else False

        detail = WebDriverWait(rahul, 20).until(assigned)
        loser = sunita if detail["driver"]["name"] == "Rahul Verma" else rahul
        winner = rahul if loser is sunita else sunita
        WebDriverWait(loser, 20).until(
            EC.visibility_of_element_located((By.XPATH, "//*[@role='alert'][contains(., 'You did not get that ride')]"))
        )
        assert not winner.find_elements(By.XPATH, "//*[@role='alert'][contains(., 'You did not get that ride')]")
    finally:
        rahul.quit()
        sunita.quit()

