#!/bin/bash
# ดึงตัวแปลงไฟล์และตัวซ่อมภาษาไทยรุ่นล่าสุดจาก story-reader
#   tools/sync-vendor.sh [path ของ story-reader]   (ค่าเริ่มต้น ../story-reader)
set -euo pipefail
cd "$(dirname "$0")/.."
SR="${1:-../story-reader}"
cp "$SR/public/reflow.js" "$SR/public/formats.js" vendor/story-reader/
cp node_modules/fflate/esm/browser.js vendor/story-reader/vendor/fflate.js
echo "อัปเดตจาก $SR ($(git -C "$SR" rev-parse --short HEAD 2>/dev/null || echo '?')) — รัน npm test แล้วลอง ingest อีกครั้ง"
