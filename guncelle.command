#!/bin/bash
cd "$(dirname "$0")"
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
  .venv/bin/pip install -r requirements.txt
fi
.venv/bin/python collect.py
echo ""
read -p "Tamamlandı. Kapatmak için Enter'a basın..."
