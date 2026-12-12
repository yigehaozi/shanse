#!/usr/bin/env python3
"""从现有 Umami 生成公开统计；凭证只从服务器文件读取。"""

import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen


MAX_SAFE_INTEGER = 9007199254740991
START_AT = 1000000000000


def count(value):
    if isinstance(value, str) and re.fullmatch(r"[0-9]+", value):
        value = int(value)
    if type(value) is not int or not 0 <= value <= MAX_SAFE_INTEGER:
        raise ValueError("统计值必须是非负安全整数")
    return value


def country_code(value):
    if value is None or value == "":
        return None
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z]{2}", value):
        raise ValueError("国家代码无效")
    return value.upper()


def build_stats(summary, countries, active, breakdown, now):
    if not isinstance(summary, dict) or not isinstance(countries, list) or not isinstance(breakdown, list):
        raise ValueError("统计响应结构无效")
    visitors = count(summary["visitors"])
    pageviews = count(summary["pageviews"])
    if isinstance(active, dict):
        active = active["count"] if "count" in active else active["visitors"]
    active = count(active)
    totals = {}
    for row in breakdown:
        if not isinstance(row, dict):
            raise ValueError("国家明细结构无效")
        code = country_code(row["country"])
        totals[code] = count(totals.get(code, 0) + count(row["views"]))
    if sum(totals.values()) != pageviews:
        raise ValueError("国家浏览量合计与总浏览量不一致")
    return {
        "active": active,
        "visitors": visitors,
        "countries": count(len(countries)),
        "pageviews": pageviews,
        "updatedAt": now // 1000,
        "countryViews": [
            {"code": code, "views": views}
            for code, views in sorted(totals.items(), key=lambda item: (-item[1], item[0] or ""))
        ],
    }


def write_stats(current_dir, stats):
    # 在同一版本目录中替换，避免读者看到半份 JSON。
    directory = Path(current_dir).resolve(strict=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=directory,
                                         prefix=".stats-", suffix=".tmp", delete=False) as output:
            temporary = Path(output.name)
            json.dump(stats, output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            output.flush()
            os.fchmod(output.fileno(), 0o644)
            os.fsync(output.fileno())
        os.replace(temporary, directory / "stats.json")
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def collect_stats():
    base = os.environ.get("UMAMI_BASE_URL", "http://127.0.0.1:3300").rstrip("/")
    website = os.environ["UMAMI_WEBSITE_ID"]
    token = Path(os.environ["UMAMI_TOKEN_FILE"]).read_text().strip()
    if not website or not token or "\n" in token or "\r" in token:
        raise ValueError("统计服务配置无效")
    base += "/api/websites/" + quote(website, safe="")
    now = int(time.time() * 1000)
    period = {"startAt": START_AT, "endAt": now}

    def get(path, query=None):
        url = base + path + ("?" + urlencode(query) if query else "")
        request = Request(url, headers={"Authorization": "Bearer " + token})
        with urlopen(request, timeout=8) as response:
            return json.load(response)

    return build_stats(
        get("/stats", period),
        get("/metrics", {**period, "type": "country"}),
        get("/active"),
        get("/breakdown", {**period, "fields": json.dumps(["country"])}),
        now,
    )


def refresh():
    current_dir = os.environ["STATS_CURRENT_DIR"]
    if not current_dir:
        raise ValueError("Missing statistics output directory")
    stats = collect_stats()
    write_stats(current_dir, stats)


def main():
    try:
        refresh()
    except Exception:
        # HTTP 异常及服务端响应可能含凭证，不输出异常内容。
        print("统计刷新失败，已保留现有数据。", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
