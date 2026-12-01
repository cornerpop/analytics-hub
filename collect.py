#!/usr/bin/env python3
"""
Analytics Hub — Main Data Collector
Reads sources.json, fetches stats & comments from all enabled platforms,
writes docs/data/latest.json, docs/data/history.json, docs/data/inbox.json,
and copies quick_replies.json for the static GitHub Pages dashboard.

Usage:
  python3 collect.py          # Fetch live data from configured APIs
  python3 collect.py --demo   # Generate realistic demo data to preview the dashboard
"""

import argparse
from datetime import datetime, timedelta, timezone
import json
import shutil
from pathlib import Path

from dotenv import load_dotenv

from collectors.youtube import collect_youtube
from collectors.instagram import collect_instagram
from collectors.facebook import collect_facebook
from collectors.tiktok import collect_tiktok
from collectors.website import collect_website

ROOT = Path(__file__).resolve().parent
SOURCES_FILE = ROOT / "sources.json"
QUICK_REPLIES_FILE = ROOT / "quick_replies.json"
DATA_DIR = ROOT / "docs" / "data"

COLLECTOR_MAP = {
    "youtube": collect_youtube,
    "instagram": collect_instagram,
    "facebook": collect_facebook,
    "tiktok": collect_tiktok,
}


def load_json(path: Path, default):
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return default


def save_json(path: Path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build_demo_data(sources: dict):
    """Generates clean demo snapshots so the dashboard works out-of-the-box."""
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")

    demo_brand_stats = {
        "corner_pop": {
            "youtube": (1240, 48500, 2310, 145, 24),
            "instagram": (890, 31200, 1840, 96, 22),
        },
        "cogito": {
            "youtube": (3420, 112400, 6120, 318, 41),
            "instagram": (2150, 64800, 4210, 204, 38),
        },
        "3_rivals": {
            "youtube": (1980, 74300, 3490, 267, 19),
            "instagram": (1120, 41900, 2190, 152, 18),
            "facebook": (640, 15200, 780, 44, 15),
        },
    }

    brands_out = []
    all_posts = []
    inbox = []

    for b in sources.get("brands", []):
        bid = b["id"]
        accounts_out = []
        b_followers = b_views = b_likes = b_comments = 0

        for acc in b.get("accounts", []):
            plat = acc["platform"]
            if not acc.get("enabled", True):
                accounts_out.append({
                    "platform": plat,
                    "label": acc.get("label", plat),
                    "status": "skipped",
                    "message": "Devre dışı (sources.json)",
                    "metrics": {},
                })
                continue

            f, v, l, c, p = demo_brand_stats.get(bid, {}).get(plat, (500, 12000, 600, 40, 10))
            b_followers += f
            b_views += v
            b_likes += l
            b_comments += c

            post_title = f"{b['name']} — Örnek Popüler İçerik ({plat.title()})"
            sample_post = {
                "id": f"demo_{bid}_{plat}_1",
                "brand_id": bid,
                "brand_name": b["name"],
                "brand_color": b.get("color", "#6c8cff"),
                "platform": plat,
                "title": post_title,
                "url": "https://example.com",
                "thumbnail": "",
                "published_at": (now - timedelta(days=1)).isoformat(),
                "views": int(v * 0.28),
                "likes": int(l * 0.25),
                "comments": int(c * 0.22),
            }
            all_posts.append(sample_post)

            inbox.append({
                "id": f"cmt_{bid}_{plat}_1",
                "brand_id": bid,
                "brand_name": b["name"],
                "brand_color": b.get("color", "#6c8cff"),
                "platform": plat,
                "author": "@demo_izleyici",
                "text": f"{b['name']} bu seri harika olmuş! Bir sonraki bölüm ne zaman geliyor?",
                "published_at": (now - timedelta(hours=3)).isoformat(),
                "likes": 12,
                "post_title": post_title,
                "post_url": "https://example.com",
                "reply_url": "https://example.com",
            })

            accounts_out.append({
                "platform": plat,
                "label": acc.get("label", plat),
                "profile_name": f"{b['name']} ({plat.title()})",
                "profile_url": "https://example.com",
                "status": "ok",
                "message": "Demo verisi",
                "metrics": {
                    "followers": f,
                    "views": v,
                    "likes": l,
                    "comments": c,
                    "posts_count": p,
                },
            })

        brands_out.append({
            "id": bid,
            "name": b["name"],
            "color": b.get("color", "#6c8cff"),
            "logo": b.get("logo", ""),
            "emoji": b.get("emoji", "📊"),
            "description": b.get("description", ""),
            "totals": {
                "followers": b_followers,
                "views": b_views,
                "likes": b_likes,
                "comments": b_comments,
            },
            "accounts": accounts_out,
        })

    # 7 günlük demo büyüme tarihçesi
    history = []
    for day_offset in range(6, -1, -1):
        d = (now - timedelta(days=day_offset)).strftime("%Y-%m-%d")
        factor = 0.86 + (6 - day_offset) * 0.023
        entry = {"date": d, "brands": {}}
        for b in brands_out:
            entry["brands"][b["id"]] = {
                "followers": int(b["totals"]["followers"] * factor),
                "views": int(b["totals"]["views"] * factor),
                "likes": int(b["totals"]["likes"] * factor),
                "comments": int(b["totals"]["comments"] * factor),
            }
        history.append(entry)

    latest = {
        "generated_at": now.isoformat(),
        "date": today_str,
        "mode": "demo",
        "hub_name": sources.get("meta", {}).get("hub_name", "Analytics Hub"),
        "brands": brands_out,
        "websites": [
            {
                "id": w["id"],
                "name": w["name"],
                "url": w.get("url", ""),
                "status": "skipped",
                "message": "Web sitesi eklemek için sources.json içinde enabled: true yapın",
                "metrics": {},
            }
            for w in sources.get("websites", [])
        ],
        "recent_posts": sorted(all_posts, key=lambda x: x["views"], reverse=True),
    }

    return latest, history, {"generated_at": now.isoformat(), "mode": "demo", "items": inbox}


def collect_live(sources: dict):
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    meta = sources.get("meta", {})
    max_posts = int(meta.get("max_recent_posts", 10))
    max_comments = int(meta.get("max_comments_per_source", 15))

    brands_out = []
    all_posts = []
    all_comments = []

    for b in sources.get("brands", []):
        bid = b["id"]
        accounts_out = []
        b_followers = b_views = b_likes = b_comments = 0

        for acc in b.get("accounts", []):
            plat = acc["platform"]
            if not acc.get("enabled", True):
                accounts_out.append({
                    "platform": plat,
                    "label": acc.get("label", plat),
                    "status": "skipped",
                    "message": "Devre dışı (sources.json)",
                    "metrics": {},
                })
                continue

            fn = COLLECTOR_MAP.get(plat)
            if not fn:
                accounts_out.append({
                    "platform": plat,
                    "label": acc.get("label", plat),
                    "status": "error",
                    "message": f"Bilinmeyen platform: {plat}",
                    "metrics": {},
                })
                continue

            print(f"  -> Çekiliyor: {b['name']} / {plat} ...")
            res = fn(acc, max_posts=max_posts, max_comments=max_comments)
            m = res.get("metrics", {})
            if res.get("status") == "ok":
                b_followers += int(m.get("followers", 0))
                b_views += int(m.get("views", 0))
                b_likes += int(m.get("likes", 0))
                b_comments += int(m.get("comments", 0))

            for p in res.get("recent_posts", []):
                p["brand_id"] = bid
                p["brand_name"] = b["name"]
                p["brand_color"] = b.get("color", "#6c8cff")
                p["platform"] = plat
                all_posts.append(p)

            for c in res.get("recent_comments", []):
                c["brand_id"] = bid
                c["brand_name"] = b["name"]
                c["brand_color"] = b.get("color", "#6c8cff")
                c["platform"] = plat
                all_comments.append(c)

            accounts_out.append({
                "platform": plat,
                "label": acc.get("label", plat),
                "profile_name": res.get("profile_name", acc.get("label", plat)),
                "profile_url": res.get("profile_url", ""),
                "status": res.get("status", "error"),
                "message": res.get("message", ""),
                "metrics": m,
            })

        brands_out.append({
            "id": bid,
            "name": b["name"],
            "color": b.get("color", "#6c8cff"),
            "logo": b.get("logo", ""),
            "emoji": b.get("emoji", "📊"),
            "description": b.get("description", ""),
            "totals": {
                "followers": b_followers,
                "views": b_views,
                "likes": b_likes,
                "comments": b_comments,
            },
            "accounts": accounts_out,
        })

    websites_out = []
    for w in sources.get("websites", []):
        if not w.get("enabled", False):
            websites_out.append({
                "id": w["id"],
                "name": w["name"],
                "url": w.get("url", ""),
                "status": "skipped",
                "message": "Devre dışı (sources.json)",
                "metrics": {},
            })
            continue
        print(f"  -> Çekiliyor: Web / {w['name']} ...")
        w_res = collect_website(w)
        websites_out.append({
            "id": w["id"],
            "name": w["name"],
            "url": w.get("url", ""),
            "status": w_res.get("status", "error"),
            "message": w_res.get("message", ""),
            "metrics": w_res.get("metrics", {}),
        })

    all_posts.sort(key=lambda x: x.get("views", 0), reverse=True)
    all_comments.sort(key=lambda x: x.get("published_at", ""), reverse=True)

    # Update daily history (replace today's snapshot if already exists)
    history = load_json(DATA_DIR / "history.json", [])
    # If previous history was demo-only or empty, start clean when live data arrives
    prev_latest = load_json(DATA_DIR / "latest.json", {})
    if prev_latest.get("mode") == "demo":
        history = []

    today_snapshot = {
        "date": today_str,
        "brands": {b["id"]: b["totals"] for b in brands_out},
    }
    history = [h for h in history if h.get("date") != today_str]
    history.append(today_snapshot)
    history = history[-90:]  # Keep last 90 days

    latest = {
        "generated_at": now.isoformat(),
        "date": today_str,
        "mode": "live",
        "hub_name": meta.get("hub_name", "Analytics Hub"),
        "brands": brands_out,
        "websites": websites_out,
        "recent_posts": all_posts[:40],
    }
    inbox = {
        "generated_at": now.isoformat(),
        "mode": "live",
        "items": all_comments[:100],
    }
    return latest, history, inbox


def main():
    parser = argparse.ArgumentParser(description="Analytics Hub Data Collector")
    parser.add_argument("--demo", action="store_true", help="Generate demo data for dashboard preview")
    args = parser.parse_args()

    load_dotenv(ROOT / ".env")
    sources = load_json(SOURCES_FILE, {})
    if not sources:
        raise SystemExit(f"sources.json not found at {SOURCES_FILE}")

    if args.demo:
        print("Demo verileri oluşturuluyor...")
        latest, history, inbox = build_demo_data(sources)
    else:
        print("Canlı sosyal medya verileri çekiliyor...")
        latest, history, inbox = collect_live(sources)

    save_json(DATA_DIR / "latest.json", latest)
    save_json(DATA_DIR / "history.json", history)
    save_json(DATA_DIR / "inbox.json", inbox)

    if QUICK_REPLIES_FILE.exists():
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy2(QUICK_REPLIES_FILE, DATA_DIR / "quick_replies.json")

    print(f"Tamamlandı! Veriler yazıldı: {DATA_DIR}")


if __name__ == "__main__":
    main()
