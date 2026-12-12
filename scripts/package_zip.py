#!/usr/bin/env python3
"""Đóng gói mã nguồn TRISFLIX thành TRISFLIX_SOURCE_CODE.zip (không có thư mục gốc,
bỏ node_modules, dist, .env, database)."""
import re
import zipfile
from pathlib import Path

PROJECT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_ZIP = PROJECT_DIR.parent / "TRISFLIX_SOURCE_CODE.zip"
EXCLUDE_DIRS = {"node_modules", "dist", ".vite", ".git", "__pycache__", "data"}
EXCLUDE_FILES = {".env", ".env.local", ".DS_Store", "Thumbs.db"}
EXCLUDE_EXT = {".sqlite", ".sqlite-wal", ".sqlite-shm", ".db", ".log", ".zip"}
SECRETS = [re.compile(r"ghp_[A-Za-z0-9]{20,}"), re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")]

count = 0
with zipfile.ZipFile(OUTPUT_ZIP, "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted(PROJECT_DIR.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(PROJECT_DIR)
        if set(rel.parts) & EXCLUDE_DIRS or p.name in EXCLUDE_FILES or p.suffix in EXCLUDE_EXT:
            continue
        if p.suffix in {".ts", ".tsx", ".js", ".mjs", ".json", ".md", ".yaml", ".sh", ".css", ".html", ".svg"}:
            text = p.read_text(errors="ignore")
            if any(r.search(text) for r in SECRETS):
                raise SystemExit(f"Phát hiện chuỗi giống khóa bí mật trong {rel}, dừng đóng gói.")
        z.write(p, rel.as_posix())
        count += 1
print(f"Đã tạo {OUTPUT_ZIP} ({count} file, {OUTPUT_ZIP.stat().st_size} bytes)")
