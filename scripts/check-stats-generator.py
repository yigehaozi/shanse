#!/usr/bin/env python3
"""运行：python3 scripts/check-stats-generator.py；无需联网或真实凭证。"""

from contextlib import redirect_stderr
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import tempfile
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlparse


spec = importlib.util.spec_from_file_location("stats_generator", Path(__file__).with_name("refresh-stats.py"))
generator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(generator)


def rejects(call):
    try:
        call()
    except (ValueError, KeyError, TypeError):
        return
    raise AssertionError("Expected invalid data to be rejected")


for invalid in [None, True, False, -1, 1.0, 1.5, float("inf"), float("nan"),
                "-1", "+1", "1.0", "1e2", " 1", "1 ", "NaN", "", "１２", 2**53, str(2**53)]:
    rejects(lambda: generator.count(invalid))
assert generator.count("9007199254740991") == 9007199254740991
for code in ["CHN", "1A", 1, True, {}, " US "]:
    rejects(lambda: generator.country_code(code))

rows = [{"country": "us", "views": "9"}, {"country": "CN", "views": "100"},
        {"country": "US", "views": "1"}, {"country": "GB", "views": 10},
        {"country": None, "views": "2"}, {"country": "", "views": 1}]
summary = {"visitors": 4, "pageviews": 123}
result = generator.build_stats(summary, [1, 2, 3], {"count": 2}, rows, 1234567890123)
assert result == {"active": 2, "visitors": 4, "countries": 3, "pageviews": 123,
                  "updatedAt": 1234567890, "countryViews": [
                      {"code": "CN", "views": 100}, {"code": "GB", "views": 10},
                      {"code": "US", "views": 10}, {"code": None, "views": 3}]}
zero = generator.build_stats({"visitors": 0, "pageviews": 0}, [], 0, [], 1234567890123)
assert zero["countryViews"] == [] and zero["pageviews"] == 0
rejects(lambda: generator.build_stats({**summary, "pageviews": 124}, [], 0, rows, 0))
rejects(lambda: generator.build_stats(summary, None, 0, rows, 0))
rejects(lambda: generator.build_stats(summary, [], 0, [None], 0))
rejects(lambda: generator.build_stats(summary, [], 0, [{"country": "US"}], 0))
rejects(lambda: generator.build_stats(summary, [], 0, [
    {"country": "US", "views": 2**53 - 1}, {"country": "us", "views": 1}], 0))

for configured in [{}, {"STATS_CURRENT_DIR": ""}]:
    with patch.dict(os.environ, configured, clear=True), \
            patch.object(generator, "collect_stats") as collect:
        rejects(generator.refresh)
        collect.assert_not_called()

with tempfile.TemporaryDirectory() as temporary:
    root = Path(temporary)
    release = root / "release"
    release.mkdir()
    current = root / "current"
    current.symlink_to(release, target_is_directory=True)
    output = release / "stats.json"
    output.write_text('{"previous":true}')
    token_file = root / "token"
    token_file.write_text("test-only-token")
    env = {"UMAMI_BASE_URL": "http://localhost:3300", "UMAMI_WEBSITE_ID": "test-site",
           "UMAMI_TOKEN_FILE": str(token_file), "STATS_CURRENT_DIR": str(current)}
    requests = []

    def fake_get(request, timeout):
        assert timeout == 8
        assert request.get_header("Authorization") == "Bearer test-only-token"
        parsed = urlparse(request.full_url)
        requests.append((parsed.path, parse_qs(parsed.query)))
        payload = {"stats": summary, "metrics": [1, 2, 3], "active": 2, "breakdown": rows}
        return io.StringIO(json.dumps(payload[parsed.path.rsplit("/", 1)[1]]))

    with patch.dict(os.environ, env), patch.object(generator, "urlopen", fake_get), \
            patch.object(generator.time, "time", return_value=1234567890.123):
        generator.refresh()
        assert json.loads(output.read_text()) == result
        assert stat.S_IMODE(output.stat().st_mode) == 0o644
        for path, query in requests:
            if not path.endswith("/active"):
                assert query["startAt"] == ["1000000000000"]
                assert query["endAt"] == ["1234567890123"]
            if path.endswith("/breakdown"):
                assert json.loads(query["fields"][0]) == ["country"]

        previous = output.read_bytes()
        stderr = io.StringIO()
        with patch.object(generator, "urlopen", side_effect=HTTPError("url", 401, "test-only-token", {}, None)), \
                redirect_stderr(stderr):
            assert generator.main() == 1
        assert output.read_bytes() == previous
        assert "test-only-token" not in stderr.getvalue()
        with patch.object(generator.os, "replace", side_effect=OSError("replace failed")), \
                redirect_stderr(io.StringIO()):
            assert generator.main() == 1
        assert output.read_bytes() == previous
        assert not list(release.glob(".stats-*.tmp"))

        with patch.object(generator, "build_stats", side_effect=ValueError("invalid response")), \
                redirect_stderr(io.StringIO()):
            assert generator.main() == 1
        assert output.read_bytes() == previous

print("PASS statistics generator: strict counts, aggregation, ordering, shared period, atomic replacement and failure preservation")
