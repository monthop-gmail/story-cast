# story-cast

อ่านเรื่องเล่าจาก **PDF, EPUB, DOCX, TXT, Markdown, HTML, FB2** แล้วสร้างตัวละครในเรื่องเป็น **AI agent** ที่คุยได้ในบทบาท โดยยึดต้นฉบับ: คำพูดตัวอย่างตรงตัว ตัวละครรู้เรื่องถึงจุดเวลาที่กำหนด และค้นความทรงจำจากย่อหน้าในเรื่องได้

```
ไฟล์เรื่อง ──ingest──▶ chapters/ ──/cast-extract──▶ cast.md ──/character-build──▶ character.md
                                                                                    │ knowledge.mjs, check.mjs
                                                                                    ▼
                                    export.mjs ──▶ AGENTS.md · Claude Code subagent · Ollama · character card · เว็บแชต
```

## เริ่มใช้
ต้องมี Node 20+ และ [Claude Code](https://claude.com/claude-code) (ใช้รัน skills)

```bash
git clone https://github.com/monthop-gmail/story-cast.git && cd story-cast
npm install
tools/content-git.sh init        # หรือ clone ถ้ามี repo เนื้อหาอยู่แล้ว (ดู "เก็บเนื้อหาแยก")
claude
> /ingest ~/นิยาย.pdf my-novel
> /cast-extract my-novel
> /character-build my-novel ชื่อตัวละคร
> /character-check my-novel <id>
```

| ขั้น | skill / คำสั่ง | ผลลัพธ์ |
|---|---|---|
| นำเข้า | `/ingest` → `node tools/ingest.mjs <ไฟล์> <slug> [--heading regex]` | `books/<slug>/chapters/NN.md`, `book.json` |
| หาตัวละคร | `/cast-extract <slug>` (ใช้ `node tools/knowledge.mjs <slug> --scan ชื่อ,…` ช่วยนับ) | `cast.md` |
| สร้างตัวละคร | `/character-build <slug> <ชื่อ>` | `characters/<id>/character.md`, `knowledge/`, `dist/` |
| ตรวจ | `/character-check <slug> <id>`, `node tools/check.mjs <slug>` | `check.md` |
| ส่งออกใหม่ | `node tools/export.mjs <slug> [id…] [--target …] [--base โมเดล]` | `dist/<slug>/` |

`character.md` คือแหล่งข้อมูลเดียวของตัวละคร (รูปแบบใน `templates/character.md`) แก้ที่ไฟล์นี้แล้วส่งออกใหม่ ทุกปลายทางจะตรงกัน

## ใช้ตัวละคร

### 1. AGENTS.md / Claude Code (`dist/<slug>/agents/<id>/`)
โฟลเดอร์ต่อตัวละคร: `AGENTS.md` (บทบาทและกติกา), `CLAUDE.md` (`@AGENTS.md`), `.claude/settings.json` (อ่านได้อย่างเดียว) และ `knowledge/` ที่ agent ค้นความทรงจำเองได้
```bash
cd dist/my-novel/agents/<id> && claude     # หรือ codex / opencode / pi ที่อ่าน AGENTS.md
```
ครั้งแรกให้กด trust โฟลเดอร์ เพื่อให้สิทธิ์อ่านอย่างเดียวใน settings.json มีผล

### 2. ทั้งเรื่องในโฟลเดอร์เดียว (`dist/<slug>/ensemble/`)
ทุกตัวละครเป็น subagent ใน `.claude/agents/` และ `AGENTS.md` เป็นผู้ดำเนินเรื่องที่ส่งคำถามไปหาตัวละคร ถามหลายตัวพร้อมกันได้

### 3. Ollama / Open WebUI (`dist/<slug>/ollama/`)
```bash
OLLAMA_HOST=http://<เซิร์ฟเวอร์>:11434 dist/my-novel/ollama/create.sh      # สร้างโมเดล <slug>/<id> ผ่าน API
```
แบบนี้ไม่มีไฟล์ knowledge/ จึงใช้ความทรงจำสรุปใน prompt แทน เปลี่ยนโมเดลฐานด้วย `--base` ตอนส่งออก
ถ้าโมเดลฐานเป็นแบบคิดก่อนตอบ (เช่น qwen3.5) ให้ปิด thinking ใน Open WebUI หรือส่ง `"think": false` ทาง API ไม่งั้นคำตอบอาจว่าง

### 4. Character card (`dist/<slug>/cards/`)
`<id>.json` เป็น chara_card_v3 ถ้ามี `characters/<id>/avatar.png` จะได้ `<id>.png` ที่ฝังการ์ดไว้ (ทั้ง v2 และ v3) นำเข้า SillyTavern หรือแอปที่รองรับได้

### 5. เว็บแชต (`dist/<slug>/web/characters.json`)
ข้อมูลสำหรับเว็บแชตระยะถัดไป ดูแบบร่างที่ `docs/web-chat.md`

## หลักการของตัวละคร
- ยึดต้นฉบับ ห้ามแต่งเหตุการณ์สำคัญ คำพูดตัวอย่างต้องตรงตัว (`check.mjs` ตรวจ)
- รู้เรื่องถึงบท `knows_until` (ทั้งใน prompt และใน `knowledge/`)
- ไม่รู้จักโลกนอกยุคของตัวเอง
- ยอมรับว่าเป็น AI เมื่อถูกถามจริงจัง และออกจากบทบาทเมื่อผู้ใช้เดือดร้อนจริง
- ตัวละครเด็ก (`minor: true`) มีกฎห้ามเนื้อหาเชิงชู้สาวและทางเพศเสมอ

## เก็บเนื้อหาแยก
repo นี้ (public) มีแค่ระบบ `.gitignore` เป็น allowlist ส่วน `books/` (ต้นฉบับ บท ตัวละคร) อยู่ใน repo **private** แยกต่างหาก ใช้ working tree เดียวกัน:
```bash
tools/content-git.sh init | clone      # ครั้งแรก
tools/content-git.sh sync "ข้อความ"     # add + commit + push เนื้อหา
tools/content-git.sh status            # คำสั่ง git อื่น ๆ
```
เปลี่ยน remote ได้ด้วย `STORY_CAST_CONTENT_REMOTE`
ใช้กับงานที่คุณเป็นเจ้าของลิขสิทธิ์ ได้รับอนุญาต หรือเป็นงานสาธารณะเท่านั้น

## โครงสร้าง
ดู `AGENTS.md` · ตัวแปลงไฟล์และตัวซ่อมภาษาไทย (สระอำหาย วรรณยุกต์เป็นรหัสควบคุม) มาจาก [story-reader](https://github.com/monthop-gmail/story-reader) อัปเดตด้วย `tools/sync-vendor.sh`

## ทดสอบ
`npm test`
