"""Google Analytics 4 (GA4) REST API collector — Today, 7d (with delta), 30d, top pages, top sources."""

import json
import os
import requests

GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly"


def _run_report(property_id: str, token: str, body: dict) -> dict:
    url = f"https://analyticsdata.googleapis.com/v1beta/properties/{property_id}:runReport"
    resp = requests.post(
        url,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=body,
        timeout=20,
    )
    resp.raise_for_status()
    return resp.json()


def _val(rows: list, idx: int, cast=int, default=0):
    try:
        v = rows[0]["metricValues"][idx]["value"]
        return cast(float(v))
    except Exception:
        return default


def collect_website(site: dict) -> dict:
    property_id = (site.get("property_id") or "").strip()
    cred_env = site.get("credentials_env", "GA4_SERVICE_ACCOUNT_JSON")
    cred_raw = os.environ.get(cred_env, "").strip()

    if not property_id or not cred_raw:
        return {
            "status": "skipped",
            "message": f"GA4 için {cred_env} bekleniyor",
            "metrics": {},
        }

    try:
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account

        info = json.loads(cred_raw) if cred_raw.startswith("{") else json.load(open(cred_raw, encoding="utf-8"))
        creds = service_account.Credentials.from_service_account_info(info, scopes=[GA4_SCOPE])
        creds.refresh(Request())
        token = creds.token

        # 1. Bugün
        r_today = _run_report(
            property_id,
            token,
            {
                "dateRanges": [{"startDate": "today", "endDate": "today"}],
                "metrics": [{"name": "activeUsers"}, {"name": "screenPageViews"}],
            },
        )
        today_rows = r_today.get("rows", [])
        today_users = _val(today_rows, 0, int, 0)
        today_views = _val(today_rows, 1, int, 0)

        # 2. Son 7 gün + Önceki 7 gün (karşılaştırma için)
        r_7d = _run_report(
            property_id,
            token,
            {
                "dateRanges": [
                    {"startDate": "7daysAgo", "endDate": "today"},
                    {"startDate": "14daysAgo", "endDate": "8daysAgo"},
                ],
                "metrics": [{"name": "activeUsers"}, {"name": "screenPageViews"}],
            },
        )
        rows_7d = r_7d.get("rows", [])
        users_7d = _val(rows_7d, 0, int, 0)
        views_7d = _val(rows_7d, 1, int, 0)
        prev_users_7d = int(float(rows_7d[1]["metricValues"][0]["value"])) if len(rows_7d) > 1 else 0
        delta_7d_pct = (
            round(((users_7d - prev_users_7d) / prev_users_7d) * 100, 1)
            if prev_users_7d > 0
            else (100.0 if users_7d > 0 else 0.0)
        )

        # 3. Son 30 gün özet
        r_30d = _run_report(
            property_id,
            token,
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "metrics": [
                    {"name": "activeUsers"},
                    {"name": "screenPageViews"},
                    {"name": "sessions"},
                    {"name": "engagementRate"},
                    {"name": "averageSessionDuration"},
                ],
            },
        )
        rows_30d = r_30d.get("rows", [])
        active_users_30d = _val(rows_30d, 0, int, 0)
        pageviews_30d = _val(rows_30d, 1, int, 0)
        sessions_30d = _val(rows_30d, 2, int, 0)
        engagement_rate = round(_val(rows_30d, 3, float, 0.0) * 100, 1)
        avg_session_sec = _val(rows_30d, 4, int, 0)

        # 4. Son 7 gün günlük trend (sparkline için)
        r_daily = _run_report(
            property_id,
            token,
            {
                "dateRanges": [{"startDate": "6daysAgo", "endDate": "today"}],
                "dimensions": [{"name": "date"}],
                "metrics": [{"name": "activeUsers"}],
                "orderBys": [{"dimension": {"dimensionName": "date"}}],
            },
        )
        daily_7d = [
            {
                "date": row["dimensionValues"][0]["value"],
                "users": int(float(row["metricValues"][0]["value"])),
            }
            for row in r_daily.get("rows", [])
        ]

        # 5. En çok ziyaret edilen ilk 3 sayfa (son 30 gün)
        r_pages = _run_report(
            property_id,
            token,
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "dimensions": [{"name": "pagePath"}],
                "metrics": [{"name": "screenPageViews"}],
                "orderBys": [{"metric": {"metricName": "screenPageViews"}, "desc": True}],
                "limit": 3,
            },
        )
        top_pages = [
            {
                "path": row["dimensionValues"][0]["value"],
                "views": int(float(row["metricValues"][0]["value"])),
            }
            for row in r_pages.get("rows", [])
        ]

        # 6. Top 3 trafik kaynağı (son 30 gün)
        r_sources = _run_report(
            property_id,
            token,
            {
                "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
                "dimensions": [{"name": "sessionDefaultChannelGroup"}],
                "metrics": [{"name": "sessions"}],
                "orderBys": [{"metric": {"metricName": "sessions"}, "desc": True}],
                "limit": 3,
            },
        )
        top_sources = [
            {
                "source": row["dimensionValues"][0]["value"],
                "sessions": int(float(row["metricValues"][0]["value"])),
            }
            for row in r_sources.get("rows", [])
        ]

        return {
            "status": "ok",
            "message": "",
            "metrics": {
                "today_users": today_users,
                "today_views": today_views,
                "users_7d": users_7d,
                "views_7d": views_7d,
                "delta_7d_pct": delta_7d_pct,
                "active_users_30d": active_users_30d,
                "pageviews_30d": pageviews_30d,
                "sessions_30d": sessions_30d,
                "engagement_rate": engagement_rate,
                "avg_session_sec": avg_session_sec,
                "daily_7d": daily_7d,
                "top_pages": top_pages,
                "top_sources": top_sources,
            },
        }
    except Exception as exc:
        return {
            "status": "error",
            "message": str(exc),
            "metrics": {},
        }
