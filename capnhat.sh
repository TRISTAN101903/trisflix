#!/data/data/com.termux/files/usr/bin/bash
# Cập nhật nhanh: giải nén zip TRISFLIX mới nhất vào thư mục này, commit và push.
set -e
cd "$(dirname "$0")"
ZIP="$(ls -t ~/storage/downloads/TRISFLIX_SOURCE_CODE*.zip 2>/dev/null | head -1)"
if [ -z "$ZIP" ]; then echo "Không thấy file TRISFLIX_SOURCE_CODE*.zip trong Downloads"; exit 1; fi
echo "Dùng: $ZIP"
unzip -o "$ZIP" -d .
git add -A
git commit -m "TRISFLIX: cap nhat" || echo "Không có gì thay đổi"
git push
