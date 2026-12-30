import json
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch
from urllib.error import HTTPError

from scripts import update_trending as job


def cards(count=6):
    return "".join(f"""
        <article class="Box-row">
          <h2><a href="/org/repo{i}"><span>org /</span> repo{i}</a></h2>
          <p>hello &amp; @world #12 &lt;test&gt; 888 stars today</p>
          <div>
            <span itemprop="programmingLanguage">Kotlin</span>
            <a href="/org/repo{i}/stargazers"><svg></svg> 12,345 </a>
            <span>1,203 stars today</span>
          </div>
        </article>""" for i in range(count))


def board(n=6, hour=10):
    return dict(schema_version=1, period="daily", fetched_at=f"2026-12-30T{hour:02d}:17:00Z",
                items=job.parse_trending(cards(n)))


class ParserTests(unittest.TestCase):
    def test_order_numbers_and_entities(self):
        items = job.parse_trending(cards())
        self.assertEqual(items[2]["rank"], 3)
        self.assertEqual(items[2]["full_name"], "org/repo2")
        self.assertEqual(items[2]["stars_today"], 1203)
        self.assertEqual(items[2]["stargazers_count"], 12345)
        self.assertIn("hello & @world", items[2]["description"])

    def test_optional_metrics(self):
        html = cards().replace("1,203 stars today", "1 star today", 1)
        html = html.replace("1,203 stars today", "", 1).replace("12,345", "", 1)
        items = job.parse_trending(html)
        self.assertIsNone(items[0]["stargazers_count"])
        self.assertEqual(items[0]["stars_today"], 1)
        self.assertIsNone(items[1]["stars_today"])

    def test_reject_bad_source(self):
        for html in ["", cards(4), cards().replace("/org/repo1", "/ORG/REPO0"),
                     cards().replace("/org/repo2", "/../bad"),
                     cards().replace("1,203 stars today", "")]:
            with self.subTest(html=html[:30]), self.assertRaises(ValueError):
                job.parse_trending(html)


class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.issue = {"number": 42, "user": {"login": job.BOT}, "title": job.TITLE,
                      "state": "open", "labels": [{"name": job.LABEL}],
                      "updated_at": "2026-12-30T08:17:15Z", "body": json.dumps(board(hour=8))}
        env = patch.dict(os.environ, {"TRENDING_ISSUE_NUMBER": ""})
        env.start()
        self.addCleanup(env.stop)

    @patch.object(job, "api")
    def test_hourly_check_recovers_missed_window(self, api):
        api.return_value = [self.issue]
        def at(hour, minute=21):
            return datetime(2026, 12, 30, hour, minute, tzinfo=timezone.utc)
        # 08:17 is fresh for both checks, but not for the next window.
        self.assertTrue(job.already_updated(at(8)))
        self.assertTrue(job.already_updated(at(9)))
        self.assertFalse(job.already_updated(at(10, 0)))
        self.assertFalse(job.already_updated(at(11)))
        self.issue["body"] = json.dumps(board(hour=10))
        self.assertTrue(job.already_updated(at(11)))
        with self.assertRaises(ValueError):
            job.already_updated(at(10, 1))
        api.return_value = []
        with self.assertRaises(ValueError):
            job.already_updated(at(11))

    @patch.object(job, "request")
    @patch.object(job, "already_updated", return_value=True)
    def test_fresh_schedule_skips_fetch_and_write(self, check, request):
        with patch("sys.argv", ["job", "--mode", "scheduled"]), patch.object(job, "report"):
            job.main()
        check.assert_called_once()
        request.assert_not_called()

    @patch.object(job, "publish", return_value=42)
    @patch.object(job, "request", return_value=cards())
    @patch.object(job, "already_updated", return_value=False)
    def test_stale_schedule_updates_without_creating(self, check, request, publish):
        with patch("sys.argv", ["job", "--mode", "scheduled"]), patch.object(job, "report"):
            job.main()
        check.assert_called_once()
        request.assert_called_once_with(job.SOURCE)
        publish.assert_called_once()
        self.assertFalse(publish.call_args.args[1])

    @patch.object(job, "api")
    def test_init_and_readback(self, api):
        data = board()
        def remote(path, method="GET", payload=None):
            if path.startswith("/issues?"):
                return []
            if path == "/labels/Trending":
                raise HTTPError(path, 404, "", {}, None)
            if path == "/labels":
                return {}
            if path == "/issues":
                self.assertEqual(method, "POST")
                self.assertEqual(payload["labels"], ["Trending"])
                self.assertNotIn("@world", payload["body"])
                self.assertEqual(json.loads(payload["body"]), data)
                self.issue["body"] = payload["body"]
            return self.issue
        api.side_effect = remote
        self.assertEqual(job.publish(data, initialize=True), 42)

    @patch.object(job.Path, "write_text")
    @patch.object(job, "api")
    def test_repeated_init_only_patches_existing_issue(self, api, backup):
        writes = []
        def remote(path, method="GET", payload=None):
            if path.startswith("/issues?"):
                return [self.issue]
            if method != "GET":
                writes.append((method, path))
                self.issue.update(payload)
                raise TimeoutError()
            return self.issue
        api.side_effect = remote
        self.assertEqual(job.publish(board(), initialize=True), 42)
        backup.assert_called_once()
        self.assertEqual(writes, [("PATCH", "/issues/42")])

    @patch.object(job, "api")
    def test_missing_ambiguous_or_changed_issue(self, api):
        for result in [[], [self.issue, self.issue], [dict(self.issue, state="closed")],
                       [dict(self.issue, labels=[{"name": "Hot"}])],
                       [dict(self.issue, user={"login": "human"})],
                       [dict(self.issue, pull_request={})], [dict(self.issue, body="bad")]]:
            api.reset_mock()
            api.return_value = result
            with self.assertRaises(ValueError):
                job.publish(board())
            self.assertEqual(api.call_count, 1)

    @patch.object(job, "api")
    def test_protect_snapshot(self, api):
        api.return_value = [self.issue]
        with self.assertRaises(ValueError):
            job.publish(board(hour=7))
        self.issue["body"] = json.dumps(board(15, 8))
        with self.assertRaises(ValueError):
            job.publish(board())
        with patch.dict(os.environ, {"TRENDING_ISSUE_NUMBER": "43"}), self.assertRaises(ValueError):
            job.publish(board(15))
        self.assertEqual(api.call_count, 3)
