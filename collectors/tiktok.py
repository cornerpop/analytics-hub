"""TikTok Display API v2 collector (requires user.info.stats and video.list scopes)."""

import os
import requests


def collect_tiktok(account: dict, max_posts: int = 10, max_comments: int = 15) -> dict:
    token_env = account.get("access_token_env", "")
    token = os.environ.get(token_env, "").strip()
    if not token:
        return {
            "status": "skipped",
            "message": f"Missing env var: {token_env}",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }

    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    try:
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
            "message": f"TikTok API (requires user.info.stats / video.list scopes): {exc}",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }
