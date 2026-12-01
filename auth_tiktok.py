#!/usr/bin/env python3
"""
Analytics Hub — TikTok Yeniden Yetkilendirme (user.info.stats + video.list)
Sırayla Corner Pop ve 3 Rivals için tarayıcıda TikTok onay ekranını açar,
yeni token'ları hem proje config.json'ına hem Analytics_Hub/.env'ye kaydeder.
"""

import hashlib
import http.server
import json
import secrets
import subprocess
import sys
import urllib.parse
import webbrowser
from pathlib import Path
import requests

ROOT = Path(__file__).resolve().parent
REDIRECT_URI = "http://localhost:8766/callback/"

ACCOUNTS = [
    {
        "name": "Corner Pop",
        "config": Path("/Users/mac/Desktop/Fa/Projeler/Corner Pop/Corner Pop Video/uploader/config.json"),
        "scopes": "user.info.basic,user.info.stats,video.list,video.upload,video.publish",
    },
    {
        "name": "3 Rivals",
        "config": Path("/Users/mac/Desktop/Fa/Projeler/3 Rivals/uploader/config.json"),
        "scopes": "user.info.basic,user.info.stats,video.list,video.upload",
    },
]


def authorize_account(acc: dict):
    cfg_path = acc["config"]
    if not cfg_path.exists():
        print(f"[ATLANDI] {acc['name']}: {cfg_path} bulunamadı.")
        return

    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    tt = cfg.get("tiktok", {})
    client_key = tt.get("client_key", "").strip()
    client_secret = tt.get("client_secret", "").strip()
    if not client_key or not client_secret:
        print(f"[ATLANDI] {acc['name']}: client_key/client_secret eksik.")
        return

    print(f"\n=== {acc['name']} TikTok Yetkilendirme ===")
    print(f"Tarayıcıda '{acc['name']}' TikTok hesabınızla giriş yapıp Authorize butonuna basın...")
    input("Hazır olduğunuzda Enter'a basın (tarayıcı açılacak)...")

    verifier = secrets.token_urlsafe(48)
    challenge = hashlib.sha256(verifier.encode("ascii")).hexdigest()
    state = secrets.token_urlsafe(16)

    auth_url = "https://www.tiktok.com/v2/auth/authorize/?" + urllib.parse.urlencode(
        {
            "client_key": client_key,
            "scope": acc["scopes"],
            "response_type": "code",
            "redirect_uri": REDIRECT_URI,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )

    result = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            parsed = urllib.parse.urlparse(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            result["code"] = qs.get("code", [""])[0]
            result["error"] = qs.get("error", [""])[0]
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(
                f"<h2>{acc['name']} TikTok bağlantısı alındı!</h2><p>Bu sekmeyi kapatıp terminale dönebilirsiniz.</p>".encode("utf-8")
            )

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(("127.0.0.1", 8766), Handler)
    print("\nEğer yanlış tarayıcı/profil açılırsa bu linki doğru TikTok hesabının açık olduğu sekmeye yapıştır:")
    print(auth_url + "\n")
    webbrowser.open(auth_url)
    server.handle_request()
    server.server_close()

    if result.get("error") or not result.get("code"):
        print(f"[HATA] {acc['name']}: Yetkilendirme alınamadı ({result}).")
        return

    tok_resp = requests.post(
        "https://open.tiktokapis.com/v2/oauth/token/",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        data={
            "client_key": client_key,
            "client_secret": client_secret,
            "code": result["code"],
            "grant_type": "authorization_code",
            "redirect_uri": REDIRECT_URI,
            "code_verifier": verifier,
        },
        timeout=20,
    )
    tok_data = tok_resp.json()
    if not tok_data.get("access_token"):
        print(f"[HATA] {acc['name']} token değişimi başarısız: {tok_data}")
        return

    tt["access_token"] = tok_data["access_token"]
    if tok_data.get("refresh_token"):
        tt["refresh_token"] = tok_data["refresh_token"]
    if tok_data.get("open_id"):
        tt["open_id"] = tok_data["open_id"]
    cfg["tiktok"] = tt
    cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] {acc['name']} güncellendi! (İzinler: {tok_data.get('scope', '')})")


def main():
    for acc in ACCOUNTS:
        authorize_account(acc)

    print("\nYerel .env senkronize ediliyor ve canlı veriler çekiliyor...")
    subprocess.run([sys.executable, str(ROOT / "sync_local_env.py")], check=True)
    subprocess.run([sys.executable, str(ROOT / "collect.py")], check=True)
    print("\nTamamlandı! Artık TikTok verileri panelde görünecek.")


if __name__ == "__main__":
    main()
