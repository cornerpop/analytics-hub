#!/bin/bash
cd "$(dirname "$0")/docs" || exit 1

# Boş port bul (8787'den başlayarak)
PORT=$(python3 -c '
import socket
for p in range(8787, 8820):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", p)) != 0:
            print(p)
            break
')

echo "Analytics Hub yerel sunucusu başlatılıyor: http://127.0.0.1:${PORT}"
(sleep 1 && open "http://127.0.0.1:${PORT}/index.html") &
python3 -m http.server "${PORT}" --bind 127.0.0.1
