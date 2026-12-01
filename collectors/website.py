"""Google Analytics 4 (GA4) REST API collector — lightweight, zero gRPC/Rust dependencies."""

import json
import os
import requests

GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly"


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

        url = f"https://analyticsdata.googleapis.com/v1beta/properties/{property_id}:runReport"
        payload = {
            "dateRanges": [{"startDate": "30daysAgo", "endDate": "today"}],
            "metrics": [
                {"name": "activeUsers"},
                {"name": "screenPageViews"},
                {"name": "sessions"},
                {"name": "engagementRate"},
            ],
        }
        resp = requests.post(
            url,
            headers={"Authorization": f"Bearer {creds.token}", "Content-Type": "application/json"},
            json=payload,
            timeout=20,
        )
        resp.raise_for_status()
        data = resp.json()
        rows = data.get("rows", [])
        vals = rows[0].get("metricValues", []) if rows else []

        return {
            "status": "ok",
            "message": "",
            "metrics": {
                "active_users_30d": int(float(vals[0]["value"])) if len(vals) > 0 else 0,
                "pageviews_30d": int(float(vals[1]["value"])) if len(vals) > 1 else 0,
                "sessions_30d": int(float(vals[2]["value"])) if len(vals) > 2 else 0,
                "engagement_rate": round(float(vals[3]["value"]) * 100, 1) if len(vals) > 3 else 0.0,
            },
        }
    except Exception as exc:
        return {
            "status": "error",
            "message": str(exc),
            "metrics": {},
        }
