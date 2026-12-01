#!/usr/bin/env python3
"""
Mevcut yerel projelerdeki uploader/config.json dosyalarından
Analytics_Hub/.env dosyasını (gizli anahtarları ekrana yazdırmadan) senkronize eder.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV_FILE = ROOT / ".env"

PROJECT_CONFIGS = {
    "CORNERPOP": Path("/Users/mac/Desktop/Fa/Projeler/Corner Pop/Corner Pop Video/uploader/config.json"),
    "COGITO": Path("/Users/mac/Desktop/Fa/Projeler/Cogito/studio/uploader/config.json"),
    "RIVALS3": Path("/Users/mac/Desktop/Fa/Projeler/3 Rivals/uploader/config.json"),
}
DEFAULT_RIVALS3_FB_PAGE_ID = "1507436835776511"


def read_existing_env(path: Path) -> dict:
    data = {}
    if not path.exists():
        return data
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        data[k.strip()] = v.strip()
    return data


def main():
    env = read_existing_env(ENV_FILE)
    env.setdefault("YOUTUBE_API_KEY", "")

    synced = []
    for prefix, cfg_path in PROJECT_CONFIGS.items():
        if not cfg_path.exists():
            continue
        cfg = json.loads(cfg_path.read_text(encoding="utf-8"))

        ig = cfg.get("instagram", {})
        if ig.get("ig_user_id") and "YOUR_" not in str(ig["ig_user_id"]):
            env[f"{prefix}_IG_USER_ID"] = str(ig["ig_user_id"]).strip()
        if ig.get("access_token") and "YOUR_" not in str(ig["access_token"]):
            env[f"{prefix}_IG_ACCESS_TOKEN"] = str(ig["access_token"]).strip()
            synced.append(f"{prefix}:Instagram")

        tt = cfg.get("tiktok", {})
        if tt.get("client_key") and "YOUR_" not in str(tt["client_key"]):
            env[f"{prefix}_TIKTOK_CLIENT_KEY"] = str(tt["client_key"]).strip()
        if tt.get("client_secret") and "YOUR_" not in str(tt["client_secret"]):
            env[f"{prefix}_TIKTOK_CLIENT_SECRET"] = str(tt["client_secret"]).strip()
        if tt.get("refresh_token") and "YOUR_" not in str(tt["refresh_token"]):
            env[f"{prefix}_TIKTOK_REFRESH_TOKEN"] = str(tt["refresh_token"]).strip()
        if tt.get("access_token") and "YOUR_" not in str(tt["access_token"]):
            env[f"{prefix}_TIKTOK_ACCESS_TOKEN"] = str(tt["access_token"]).strip()
            synced.append(f"{prefix}:TikTok")

        if prefix == "RIVALS3":
            fb = cfg.get("facebook", {})
            fb_page = fb.get("page_id") or DEFAULT_RIVALS3_FB_PAGE_ID
            fb_tok = fb.get("access_token") or ig.get("access_token", "")
            if fb_page and fb_tok and "YOUR_" not in str(fb_tok):
                env["RIVALS3_FB_PAGE_ID"] = str(fb_page).strip()
                env["RIVALS3_FB_ACCESS_TOKEN"] = str(fb_tok).strip()
                synced.append("RIVALS3:Facebook")

    lines = [
        "# Analytics Hub — Yerel .env (git'e commit edilmez)",
        f"YOUTUBE_API_KEY={env.get('YOUTUBE_API_KEY', '')}",
        "",
    ]
    for key in sorted(k for k in env if k != "YOUTUBE_API_KEY"):
        lines.append(f"{key}={env[key]}")

    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("Yerel .env güncellendi. Senkronize edilenler:", ", ".join(synced))


if __name__ == "__main__":
    main()
