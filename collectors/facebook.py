"""Facebook Page Graph API collector (followers, recent posts, comments)."""

import os
import requests


def collect_facebook(account: dict, max_posts: int = 10, max_comments: int = 15) -> dict:
    page_id_env = account.get("page_id_env", "")
    token_env = account.get("access_token_env", "")
    page_id = os.environ.get(page_id_env, "").strip()
    token = os.environ.get(token_env, "").strip()

    if not page_id or not token:
        return {
            "status": "skipped",
            "message": f"Missing env vars: {page_id_env} / {token_env}",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }

    version = account.get("graph_version", "v21.0")
    base = f"https://graph.facebook.com/{version}"

    try:
        # User token verildiyse /me/accounts üzerinden ilgili sayfanın Page Token'ını çöz
        page_token = token
        try:
            acc_resp = requests.get(
                f"{base}/me/accounts",
                params={"fields": "id,access_token", "access_token": token},
                timeout=15,
            )
            if acc_resp.ok:
                for p in acc_resp.json().get("data", []):
                    if str(p.get("id")) == str(page_id) and p.get("access_token"):
                        page_token = p["access_token"]
                        break
        except Exception:
            pass

        page_resp = requests.get(
            f"{base}/{page_id}",
            params={
                "fields": "name,followers_count,fan_count,link",
                "access_token": page_token,
            },
            timeout=20,
        )
        page_resp.raise_for_status()
        page = page_resp.json()

        posts_resp = requests.get(
            f"{base}/{page_id}/posts",
            params={
                "fields": "id,message,created_time,permalink_url,full_picture,likes.summary(true),comments.summary(true)",
                "limit": min(max_posts, 20),
                "access_token": page_token,
            },
            timeout=20,
        )
        posts_resp.raise_for_status()
        posts = posts_resp.json().get("data", [])

        recent_posts = []
        recent_comments = []
        total_likes = 0
        total_comments = 0

        for p in posts:
            likes = int(p.get("likes", {}).get("summary", {}).get("total_count", 0))
            comments_cnt = int(p.get("comments", {}).get("summary", {}).get("total_count", 0))
            total_likes += likes
            total_comments += comments_cnt

            msg = (p.get("message") or "").strip()
            title = msg.splitlines()[0][:90] if msg else "Facebook Post"
            permalink = p.get("permalink_url", "")

            recent_posts.append(
                {
                    "id": p["id"],
                    "title": title,
                    "url": permalink,
                    "thumbnail": p.get("full_picture", ""),
                    "published_at": p.get("created_time", ""),
                    "views": 0,
                    "likes": likes,
                    "comments": comments_cnt,
                }
            )

            if comments_cnt > 0 and len(recent_comments) < max_comments:
                try:
                    c_resp = requests.get(
                        f"{base}/{p['id']}/comments",
                        params={
                            "fields": "id,message,from,created_time,like_count",
                            "limit": min(5, max_comments - len(recent_comments)),
                            "access_token": page_token,
                        },
                        timeout=10,
                    )
                    if c_resp.ok:
                        for c in c_resp.json().get("data", []):
                            author = c.get("from", {}).get("name", "Facebook User")
                            recent_comments.append(
                                {
                                    "id": c.get("id", ""),
                                    "author": author,
                                    "text": c.get("message", ""),
                                    "published_at": c.get("created_time", ""),
                                    "likes": int(c.get("like_count", 0)),
                                    "post_title": title,
                                    "post_url": permalink,
                                    "reply_url": permalink,
                                }
                            )
                except Exception:
                    pass

        followers = int(page.get("followers_count") or page.get("fan_count") or 0)
        return {
            "status": "ok",
            "message": "",
            "profile_name": page.get("name", account.get("label", "")),
            "profile_url": page.get("link", f"https://www.facebook.com/{page_id}"),
            "metrics": {
                "followers": followers,
                "views": 0,
                "likes": total_likes,
                "comments": total_comments,
                "posts_count": len(posts),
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
