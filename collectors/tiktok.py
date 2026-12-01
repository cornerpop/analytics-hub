"""TikTok Display API v2 collector with automatic refresh_token renewal."""

import os
import requests


def _refresh_access_token(client_key: str, client_secret: str, refresh_token: str) -> str:
    resp = requests.post(
        "https://open.tiktokapis.com/v2/oauth/token/",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data={
            "client_key": client_key,
            "client_secret": client_secret,
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
        },
        timeout=20,
    )
    resp.raise_for_status()
    data = resp.json()
    if data.get("access_token"):
        return data["access_token"]
    raise RuntimeError(f"TikTok token refresh failed: {data}")


def collect_tiktok(account: dict, max_posts: int = 10, max_comments: int = 15) -> dict:
    ck = os.environ.get(account.get("client_key_env", ""), "").strip()
    cs = os.environ.get(account.get("client_secret_env", ""), "").strip()
    rt = os.environ.get(account.get("refresh_token_env", ""), "").strip()
    token = os.environ.get(account.get("access_token_env", ""), "").strip()

    try:
        if ck and cs and rt:
            token = _refresh_access_token(ck, cs, rt)
        elif not token:
            return {
                "status": "skipped",
                "message": "TikTok kimlik bilgileri eksik (.env / Secrets)",
                "metrics": {},
                "recent_posts": [],
                "recent_comments": [],
            }

        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

        u_resp = requests.get(
            "https://open.tiktokapis.com/v2/user/info/",
            params={"fields": "display_name,profile_deep_link,follower_count,likes_count,video_count"},
            headers=headers,
            timeout=20,
        )
        u_resp.raise_for_status()
        user = u_resp.json().get("data", {}).get("user", {})

        recent_posts = []
        total_views = 0
        total_comments = 0

        v_resp = requests.post(
            "https://open.tiktokapis.com/v2/video/list/",
            params={"fields": "id,title,share_url,cover_image_url,create_time,view_count,like_count,comment_count"},
            headers=headers,
            json={"max_count": min(max_posts, 20)},
            timeout=20,
        )
        if v_resp.ok:
            for v in v_resp.json().get("data", {}).get("videos", []):
                views = int(v.get("view_count", 0))
                likes = int(v.get("like_count", 0))
                comments = int(v.get("comment_count", 0))
                total_views += views
                total_comments += comments
                recent_posts.append(
                    {
                        "id": v.get("id", ""),
                        "title": (v.get("title") or "TikTok Video")[:90],
                        "url": v.get("share_url", ""),
                        "thumbnail": v.get("cover_image_url", ""),
                        "published_at": str(v.get("create_time", "")),
                        "views": views,
                        "likes": likes,
                        "comments": comments,
                    }
                )

        return {
            "status": "ok",
            "message": "",
            "profile_name": user.get("display_name", account.get("label", "")),
            "profile_url": user.get("profile_deep_link", ""),
            "metrics": {
                "followers": int(user.get("follower_count", 0)),
                "views": total_views,
                "likes": int(user.get("likes_count", 0)),
                "comments": total_comments,
                "posts_count": int(user.get("video_count", 0)),
            },
            "recent_posts": recent_posts,
            "recent_comments": [],
        }
    except Exception as exc:
        return {
            "status": "error",
            "message": str(exc),
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }
