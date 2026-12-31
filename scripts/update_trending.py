"""Publish one validated GitHub Trending daily snapshot to a dedicated Issue."""
import argparse
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup

SOURCE = "https://github.com/trending"
API = "https://api.github.com/repos/renyuzhuo/GitHub-Top"
LABEL = "Trending"
TITLE = "[Trending] GitHub Daily"
BOT = "github-actions[bot]"
REPO = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}")
BEIJING = timezone(timedelta(hours=8))
MIN_ITEMS, MAX_ITEMS = 5, 100


def valid_repo(name):
    return (isinstance(name, str) and REPO.fullmatch(name) is not None
            and name.split("/")[1] not in (".", ".."))


def number(text):
    value = text.replace(",", "").strip()
    return int(value) if re.fullmatch(r"[0-9]+", value) else None


def parse_trending(html):
    cards = BeautifulSoup(html, "html.parser").select("article.Box-row")
    items, seen = [], set()
    for card in cards:
        link = card.select_one("h2 a[href]")
        name = link["href"].strip("/") if link else ""
        if not valid_repo(name):
            raise ValueError("Unexpected repository link")
        if name.lower() in seen:
            raise ValueError("Duplicate repository")
        seen.add(name.lower())
        desc = card.find("p")
        language = card.select_one('[itemprop="programmingLanguage"]')
        total = card.select_one('a[href$="/stargazers"]')
        # Only inspect the stats row. Descriptions can contain arbitrary numbers.
        stats = total.parent if total else card
        today = re.search(r"([0-9][0-9,]*)\s+stars?\s+today\b",
                          stats.get_text(" ", strip=True), re.I)
        items.append({
            "rank": len(items) + 1,
            "full_name": name,
            "description": " ".join(desc.stripped_strings)[:320] if desc else "",
            "language": language.get_text(strip=True)[:64] if language else "",
            "stars_today": number(today.group(1)) if today else None,
            "stargazers_count": number(total.get_text(strip=True)) if total else None,
        })
    if not MIN_ITEMS <= len(items) <= MAX_ITEMS:
        raise ValueError("Unexpected daily list size: %d" % len(items))
    if not any(i["stars_today"] is not None for i in items):
        raise ValueError("Missing daily star counts, check Trending markup")
    return items


def snapshot(items):
    return {"schema_version": 1, "period": "daily",
            "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "items": items}


def load_descriptions():
    try:
        path = Path(__file__).with_name("trending_zh.json")
        entries = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError):
        return {}
    return entries if isinstance(entries, dict) else {}


def beijing_date(fetched_at):
    utc = datetime.strptime(fetched_at, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    return utc.astimezone(BEIJING).date()


def previous_day(fetched_at, old):
    if old is None:
        return None
    today = beijing_date(fetched_at)
    yesterday = today - timedelta(days=1)
    last_day = beijing_date(old["fetched_at"])
    if last_day == yesterday:
        names = []
        for rank, row in enumerate(old["items"], 1):
            if not isinstance(row, dict) or type(row.get("rank")) is not int or row["rank"] != rank:
                return None
            names.append(row.get("full_name"))
    elif last_day == today:
        # A same-day refresh must not turn the preceding two-hour window into yesterday.
        baseline = old.get("previous_day")
        if not isinstance(baseline, dict) or baseline.get("date") != yesterday.isoformat():
            return None
        names = baseline.get("names")
    else:
        return None
    if (not isinstance(names, list) or not MIN_ITEMS <= len(names) <= MAX_ITEMS
            or not all(valid_repo(name) for name in names)
            or len({name.lower() for name in names}) != len(names)):
        return None
    return {"date": yesterday.isoformat(), "names": names}


def enrich_snapshot(board, old, descriptions):
    result = dict(board, items=[row.copy() for row in board["items"]])
    for row in result["items"]:
        row.pop("description_zh", None)
        text = descriptions.get(row["full_name"].lower())
        if isinstance(text, str):
            text = text.strip()
            if 0 < len(text) <= 320 and text.isprintable():
                row["description_zh"] = text
    result.pop("previous_day", None)
    baseline = previous_day(board["fetched_at"], old)
    if baseline:
        result["previous_day"] = baseline
    return result


def issue_body(board):
    data = board.copy()
    while True:
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        # Avoid notifying mentioned accounts or creating cross-references in Markdown.
        body = body.replace("@", r"\u0040").replace("#", r"\u0023").replace("<", r"\u003c")
        if len(body.encode("utf-8")) <= 60000:
            return body
        if "previous_day" in data:
            del data["previous_day"]
        elif any("description_zh" in row for row in data["items"]):
            data["items"] = [{k: v for k, v in row.items() if k != "description_zh"}
                             for row in data["items"]]
        else:
            raise ValueError("Snapshot exceeds Issue size budget")


def request(url, method="GET", data=None):
    headers = {"User-Agent": "GitHub-Top-Trending", "Accept-Language": "en"}
    if url.startswith(API + "/"):
        headers.update({"Authorization": "Bearer " + os.environ["GITHUB_TOKEN"],
                        "Accept": "application/vnd.github+json",
                        "Content-Type": "application/json"})
    payload = json.dumps(data).encode() if data is not None else None
    req = Request(url, data=payload, method=method, headers=headers)
    # A timed-out write may already have succeeded. Never repeat a POST blindly.
    for attempt in range(3):
        try:
            with urlopen(req, timeout=25) as response:
                raw = response.read().decode("utf-8")
                return raw if url == SOURCE else json.loads(raw)
        except (URLError, TimeoutError) as exc:
            if attempt == 2 or method != "GET":
                raise
            delay = 2 ** (attempt + 1)
            if isinstance(exc, HTTPError) and exc.code < 500:
                wait = exc.headers.get("Retry-After", "")
                if exc.code not in (403, 429) or not wait.isdigit() or int(wait) > 60:
                    raise
                delay = max(delay, int(wait))
            time.sleep(delay)


def api(path, method="GET", data=None):
    return request(API + path, method, data)


def verify_issue(issue):
    if (issue.get("pull_request") is not None or issue["title"] != TITLE
            or issue["state"] != "open" or issue["user"]["login"] != BOT
            or {label["name"] for label in issue["labels"]} != {LABEL}):
        raise ValueError("Refusing to modify an unrecognized or closed Issue")


def previous_body(issue):
    verify_issue(issue)
    old = json.loads(issue["body"])
    if old["schema_version"] != 1 or old["period"] != "daily" or not isinstance(old["items"], list):
        raise ValueError("Unexpected previous snapshot")
    return old


def find_issue():
    matches = api("/issues?state=all&labels=Trending&per_page=2")
    if len(matches) > 1:
        raise ValueError("Trending label must identify a single Issue")
    pin = os.getenv("TRENDING_ISSUE_NUMBER", "").strip()
    if pin and (not matches or str(matches[0]["number"]) != pin):
        raise ValueError("Trending Issue number does not match configured number")
    if matches:
        verify_issue(matches[0])
        return matches[0]
    return None


def publish(board, initialize=False):
    current = find_issue()
    old = None
    if current:
        old = previous_body(current)
        if len(board["items"]) * 2 < len(old["items"]):
            raise ValueError("Daily list lost over half its entries")
        if board["fetched_at"] <= old["fetched_at"]:
            raise ValueError("Snapshot is not newer than the published one")
    body = issue_body(enrich_snapshot(board, old, load_descriptions()))
    if current:
        Path("previous-trending.json").write_text(current["body"], encoding="utf-8")
        path = "/issues/%d" % current["number"]
        latest = api(path)
        verify_issue(latest)
        if latest["updated_at"] != current["updated_at"] or latest["body"] != current["body"]:
            raise ValueError("Issue changed during update")
        try:
            api(path, "PATCH", {"body": body})
        except (URLError, TimeoutError):
            # Read back once to distinguish a lost response from a failed write.
            if api(path)["body"] != body:
                raise
    else:
        if not initialize:
            raise ValueError("No Trending Issue. Run the initialize action first.")
        # Do not duplicate an existing bot-owned Issue whose label was removed.
        for page in range(1, 11):
            batch = api(f"/issues?state=all&creator=github-actions%5Bbot%5D&per_page=100&page={page}")
            if any(row["title"] == TITLE for row in batch):
                raise ValueError("Existing bot Issue has lost its Trending label")
            if len(batch) < 100:
                break
        else:
            raise ValueError("Could not check all existing bot Issues")
        try:
            api("/labels/Trending")
        except HTTPError as exc:
            if exc.code != 404:
                raise
            api("/labels", "POST", {"name": LABEL, "color": "EF5350"})
        try:
            created = api("/issues", "POST", {"title": TITLE, "labels": [LABEL], "body": body})
        except (URLError, TimeoutError):
            created = find_issue()
            if not created or created["body"] != body:
                raise
        path = "/issues/%d" % created["number"]
    saved = api(path)
    verify_issue(saved)
    if saved["body"] != body:
        raise ValueError("Published Issue failed read-back verification")
    return saved["number"]


def report(message):
    print(message)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            print(message, file=out)


def already_updated(now):
    issue = find_issue()
    if not issue:
        raise ValueError("No Trending Issue. Run the initialize action first.")
    fetched = datetime.strptime(previous_body(issue)["fetched_at"], "%Y-%m-%dT%H:%M:%SZ")
    fetched = fetched.replace(tzinfo=timezone.utc)
    if fetched > now:
        raise ValueError("Trending Issue timestamp is in the future")
    start = now.replace(hour=now.hour // 2 * 2, minute=0, second=0, microsecond=0)
    return fetched >= start


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", choices=["preview", "initialize", "update", "scheduled"], default="preview")
    args = parser.parse_args()
    stage = "schedule check"
    try:
        if args.mode == "scheduled" and already_updated(datetime.now(timezone.utc)):
            report("Skipped: Trending is already up to date for this two-hour window.")
            return
        stage = "fetch"
        html = request(SOURCE)
        stage = "parse"
        board = snapshot(parse_trending(html))
        report("Daily: %d repositories at %s" % (len(board["items"]), board["fetched_at"]))
        report("Top five: " + ", ".join(row["full_name"] for row in board["items"][:5]))
        if args.mode != "preview":
            stage = "publish"
            issue = publish(board, args.mode == "initialize")
            report("Verified Trending Issue #%d" % issue)
    except Exception as exc:
        report("Failed at %s (%s)" % (stage, type(exc).__name__))
        raise


if __name__ == "__main__":
    main()
