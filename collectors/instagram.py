"""Instagram Graph API collector (profile stats, recent media, recent comments)."""

import os
import requests


def collect_instagram(account: dict, max_posts: int = 10, max_comments: int = 15) -> dict:
    user_id_env = account.get("ig_user_id_env", "")
    token_env = account.get("access_token_env", "")
    ig_user_id = os.environ.get(user_id_env, "").strip()
    token = os.environ.get(token_env, "").strip()

    if not ig_user_id or not token:
        return {
            "status": "skipped",
            "message": f"Missing env vars: {user_id_env} / {token_env}",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }

    version = account.get("graph_version", "v21.0")
    base = f"https://graph.facebook.com/{version}"

    try:
        profile_resp = requests.get(
            f"{base}/{ig_user_id}",
            params={
                "fields": "username,name,followers_count,media_count",
                "access_token": token,
            },
            timeout=20,
        )
        profile_resp.raise_for_status()
        profile = profile_resp.json()

        media_resp = requests.get(
            f"{base}/{ig_user_id}/media",
            params={
                "fields": "id,caption,media_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count",
                "limit": min(max_posts, 25),
                "access_token": token,
            },
            timeout=20,
        )
        media_resp.raise_for_status()
        media_items = media_resp.json().get("data", [])

        recent_posts = []
        recent_comments = []
        total_likes = 0
        total_comments = 0
        total_views = 0

        for m in media_items:
            likes = int(m.get("like_count", 0))
            comments_cnt = int(m.get("comments_count", 0))
            total_likes += likes
            total_comments += comments_cnt

            # Try fetching views (Meta v22+) or plays insight per Reel/Video
            views = 0
            if m.get("media_type") in ("VIDEO", "REELS"):
                for metric_name in ("views", "plays"):
                    try:
                        ins_resp = requests.get(
                            f"{base}/{m['id']}/insights",
                            params={"metric": metric_name, "access_token": token},
                            timeout=10,
                        )
                        if ins_resp.ok:
                            ins_data = ins_resp.json().get("data", [])
                            if ins_data and ins_data[0].get("values"):
                                views = int(ins_data[0]["values"][0].get("value", 0))
                                break
                    except Exception:
                        pass
            total_views += views

            caption = (m.get("caption") or "").strip()
            first_line = caption.splitlines()[0][:90] if caption else "Instagram Post"
            permalink = m.get("permalink", "")

            recent_posts.append(
                {
                    "id": m["id"],
                    "title": first_line,
                    "url": permalink,
                    "thumbnail": m.get("thumbnail_url") or m.get("media_url") or "",
                    "published_at": m.get("timestamp", ""),
                    "views": views,
                    "likes": likes,
                    "comments": comments_cnt,
                }
            )

            # Fetch comments for posts that have them until max_comments is reached
            if comments_cnt > 0 and len(recent_comments) < max_comments:
                try:
                    c_resp = requests.get(
                        f"{base}/{m['id']}/comments",
                        params={
                            "fields": "id,text,username,timestamp,like_count",
                            "limit": min(5, max_comments - len(recent_comments)),
                            "access_token": token,
                        },
                        timeout=10,
                    )
                    if c_resp.ok:
                        for c in c_resp.json().get("data", []):
                            recent_comments.append(
                                {
                                    "id": c.get("id", ""),
                                    "author": f"@{c.get('username', 'instagram_user')}",
                                    "text": c.get("text", ""),
                                    "published_at": c.get("timestamp", ""),
                                    "likes": int(c.get("like_count", 0)),
                                    "post_title": first_line,
                                    "post_url": permalink,
                                    "reply_url": permalink,
                                }
                            )
                except Exception:
                    pass

        username = profile.get("username", "")
        return {
            "status": "ok",
            "message": "",
            "profile_name": f"@{username}" if username else account.get("label", ""),
            "profile_url": f"https://www.instagram.com/{username}/" if username else "",
            "metrics": {
                "followers": int(profile.get("followers_count", 0)),
                "views": total_views,
                "likes": total_likes,
                "comments": total_comments,
                "posts_count": int(profile.get("media_count", 0)),
            },
            "recent_posts": recent_posts,
            "recent_comments": recent_comments,
        }
    except Exception as exc:
        msg = str(exc).split("?")[0] if "access_token=" in str(exc) else str(exc)
        return {
            "status": "error",
            "message": msg,
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }
