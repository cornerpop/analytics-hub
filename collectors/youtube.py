"""YouTube Data API v3 collector (channel stats, recent videos, recent comments)."""

import os
import requests

API_BASE = "https://www.googleapis.com/youtube/v3"


def _get_json(endpoint: str, params: dict) -> dict:
    resp = requests.get(f"{API_BASE}/{endpoint}", params=params, timeout=20)
    resp.raise_for_status()
    return resp.json()


def collect_youtube(account: dict, max_posts: int = 10, max_comments: int = 15) -> dict:
    api_key = os.environ.get(account.get("api_key_env", "YOUTUBE_API_KEY"), "").strip()
    if not api_key:
        return {
            "status": "skipped",
            "message": f"Missing env var: {account.get('api_key_env', 'YOUTUBE_API_KEY')}",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }

    channel_id = (account.get("channel_id") or "").strip()
    handle = (account.get("handle") or "").strip()
    if not channel_id and not handle:
        return {
            "status": "skipped",
            "message": "Set channel_id or handle in sources.json",
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }

    try:
        ch_params = {"part": "snippet,statistics,contentDetails", "key": api_key}
        if channel_id:
            ch_params["id"] = channel_id
        else:
            ch_params["forHandle"] = handle.lstrip("@")

        ch_data = _get_json("channels", ch_params)
        items = ch_data.get("items", [])
        if not items:
            return {
                "status": "error",
                "message": f"Channel not found ({channel_id or handle})",
                "metrics": {},
                "recent_posts": [],
                "recent_comments": [],
            }

        ch = items[0]
        resolved_channel_id = ch["id"]
        stats = ch.get("statistics", {})
        uploads_playlist = (
            ch.get("contentDetails", {})
            .get("relatedPlaylists", {})
            .get("uploads", "")
        )

        followers = int(stats.get("subscriberCount", 0))
        total_views = int(stats.get("viewCount", 0))
        posts_count = int(stats.get("videoCount", 0))

        recent_posts = []
        total_recent_likes = 0
        total_recent_comments = 0

        if uploads_playlist:
            pl_data = _get_json(
                "playlistItems",
                {
                    "part": "contentDetails",
                    "playlistId": uploads_playlist,
                    "maxResults": min(max_posts, 50),
                    "key": api_key,
                },
            )
            video_ids = [
                it["contentDetails"]["videoId"]
                for it in pl_data.get("items", [])
                if it.get("contentDetails", {}).get("videoId")
            ]

            if video_ids:
                vids_data = _get_json(
                    "videos",
                    {
                        "part": "snippet,statistics",
                        "id": ",".join(video_ids),
                        "key": api_key,
                    },
                )
                for v in vids_data.get("items", []):
                    sn = v.get("snippet", {})
                    vs = v.get("statistics", {})
                    likes = int(vs.get("likeCount", 0))
                    comments = int(vs.get("commentCount", 0))
                    views = int(vs.get("viewCount", 0))
                    total_recent_likes += likes
                    total_recent_comments += comments
                    thumbs = sn.get("thumbnails", {})
                    thumb_url = (
                        thumbs.get("medium", {}).get("url")
                        or thumbs.get("default", {}).get("url")
                        or ""
                    )
                    recent_posts.append(
                        {
                            "id": v["id"],
                            "title": sn.get("title", ""),
                            "url": f"https://www.youtube.com/watch?v={v['id']}",
                            "thumbnail": thumb_url,
                            "published_at": sn.get("publishedAt", ""),
                            "views": views,
                            "likes": likes,
                            "comments": comments,
                        }
                    )

        recent_comments = []
        try:
            ct_data = _get_json(
                "commentThreads",
                {
                    "part": "snippet",
                    "allThreadsRelatedToChannelId": resolved_channel_id,
                    "maxResults": min(max_comments, 50),
                    "order": "time",
                    "textFormat": "plainText",
                    "key": api_key,
                },
            )
            title_by_id = {p["id"]: p["title"] for p in recent_posts}
            for th in ct_data.get("items", []):
                top = th.get("snippet", {}).get("topLevelComment", {})
                cs = top.get("snippet", {})
                vid = cs.get("videoId", "")
                cid = top.get("id", th.get("id", ""))
                post_url = f"https://www.youtube.com/watch?v={vid}" if vid else ""
                reply_url = f"https://www.youtube.com/watch?v={vid}&lc={cid}" if vid and cid else post_url
                recent_comments.append(
                    {
                        "id": cid,
                        "author": cs.get("authorDisplayName", "Unknown"),
                        "text": cs.get("textDisplay", ""),
                        "published_at": cs.get("publishedAt", ""),
                        "likes": int(cs.get("likeCount", 0)),
                        "post_title": title_by_id.get(vid, f"Video {vid}"),
                        "post_url": post_url,
                        "reply_url": reply_url,
                    }
                )
        except requests.HTTPError:
            # Comments might be disabled on some channels; keep channel stats intact.
            pass

        return {
            "status": "ok",
            "message": "",
            "profile_name": ch.get("snippet", {}).get("title", account.get("label", "")),
            "profile_url": f"https://www.youtube.com/channel/{resolved_channel_id}",
            "metrics": {
                "followers": followers,
                "views": total_views,
                "likes": total_recent_likes,
                "comments": total_recent_comments,
                "posts_count": posts_count,
            },
            "recent_posts": recent_posts,
            "recent_comments": recent_comments,
        }
    except Exception as exc:
        msg = str(exc).split("?")[0] if "key=" in str(exc) else str(exc)
        return {
            "status": "error",
            "message": msg,
            "metrics": {},
            "recent_posts": [],
            "recent_comments": [],
        }
