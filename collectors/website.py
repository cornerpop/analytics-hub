"""Google Analytics 4 (GA4) website collector — ready for future website tracking."""

import json
import os


def collect_website(site: dict) -> dict:
    property_id = (site.get("property_id") or "").strip()
    cred_env = site.get("credentials_env", "GA4_SERVICE_ACCOUNT_JSON")
    cred_raw = os.environ.get(cred_env, "").strip()

    if not property_id or not cred_raw:
        return {
            "status": "skipped",
            "message": f"Set property_id and {cred_env} to enable GA4 tracking",
            "metrics": {},
        }

    try:
        from google.analytics.data_v1beta import BetaAnalyticsDataClient
        from google.analytics.data_v1beta.types import DateRange, Metric, RunReportRequest
        from google.oauth2 import service_account

        info = json.loads(cred_raw) if cred_raw.startswith("{") else json.load(open(cred_raw, encoding="utf-8"))
        creds = service_account.Credentials.from_service_account_info(info)
        client = BetaAnalyticsDataClient(credentials=creds)

        request = RunReportRequest(
            property=f"properties/{property_id}",
            date_ranges=[DateRange(start_date="30daysAgo", end_date="today")],
            metrics=[
                Metric(name="activeUsers"),
                Metric(name="screenPageViews"),
                Metric(name="sessions"),
                Metric(name="engagementRate"),
            ],
        )
        response = client.run_report(request)
        row = response.rows[0].metric_values if response.rows else []

        return {
            "status": "ok",
            "message": "",
            "metrics": {
                "active_users_30d": int(float(row[0].value)) if len(row) > 0 else 0,
                "pageviews_30d": int(float(row[1].value)) if len(row) > 1 else 0,
                "sessions_30d": int(float(row[2].value)) if len(row) > 2 else 0,
                "engagement_rate": round(float(row[3].value) * 100, 1) if len(row) > 3 else 0.0,
            },
        }
    except ImportError:
        return {
            "status": "skipped",
            "message": "Install google-analytics-data package to enable GA4",
            "metrics": {},
        }
    except Exception as exc:
        return {
            "status": "error",
            "message": str(exc),
            "metrics": {},
        }
