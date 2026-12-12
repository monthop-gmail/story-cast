#!/bin/bash
# จัดการ repo เนื้อหา (private) ที่ใช้ working tree เดียวกับ repo ระบบ
#   tools/content-git.sh sync ["ข้อความ"]   add + commit + push เนื้อหาทั้งหมด
#   tools/content-git.sh clone              ครั้งแรกบนเครื่องใหม่ (หลัง clone repo ระบบแล้ว)
#   tools/content-git.sh <คำสั่ง git>        เช่น status, log, diff
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE="${STORY_CAST_CONTENT_REMOTE:-https://github.com/monthop-gmail/story-cast-content.git}"
G=(git --git-dir=.git-content --work-tree=.)
CONTENT=(books)
EXCLUDE=(':(exclude,glob)**/*.mp4' ':(exclude,glob)**/*.wav' ':(exclude,glob)**/*.mp3')

case "${1:-}" in
  init)
    [ -d .git-content ] && { echo ".git-content มีอยู่แล้ว"; exit 1; }
    git init -q --bare .git-content
    "${G[@]}" config core.bare false
    "${G[@]}" config status.showUntrackedFiles no
    "${G[@]}" remote add origin "$REMOTE"
    "${G[@]}" symbolic-ref HEAD refs/heads/main
    echo "สร้าง .git-content แล้ว (origin = $REMOTE)";;
  clone)
    git clone -q --bare "$REMOTE" .git-content
    "${G[@]}" config core.bare false
    "${G[@]}" config remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'
    "${G[@]}" config status.showUntrackedFiles no
    "${G[@]}" checkout -- "${CONTENT[@]}"
    echo "ดึงเนื้อหาแล้ว";;
  sync)
    "${G[@]}" add -f -A -- "${CONTENT[@]}" "${EXCLUDE[@]}"
    if "${G[@]}" diff --cached --quiet; then echo "ไม่มีอะไรเปลี่ยน"; else
      "${G[@]}" commit -q -m "${2:-อัปเดตเนื้อหา}"; echo "commit แล้ว"; fi
    "${G[@]}" push -q -u origin "$("${G[@]}" branch --show-current)";;
  *) "${G[@]}" "$@";;
esac
