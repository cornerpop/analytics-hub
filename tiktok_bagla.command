#!/bin/bash
cd "$(dirname "$0")"
.venv/bin/python auth_tiktok.py
echo ""
read -p "Kapatmak için Enter'a basın..."
