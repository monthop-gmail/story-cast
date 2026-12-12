# AGENTS.md: story-cast

คำแนะนำสำหรับ AI agent (Claude Code, Codex, opencode, pi ฯลฯ) ที่ทำงานใน repo นี้
**สื่อสารกับผู้ใช้เป็นภาษาไทยเสมอ**

## repo นี้คืออะไร
ระบบอ่านเรื่องเล่า (นิยาย เรื่องสั้น บันทึก) จาก PDF, EPUB, DOCX, TXT, MD, HTML, FB2 แล้วสร้างตัวละครในเรื่องเป็น AI agent ที่คุยได้ในบทบาท ข้อมูลตัวละครมีแหล่งเดียวคือ `character.md` แล้วส่งออกไปหลายปลายทาง

```
books/<slug>/                 เนื้อหา (อยู่ใน repo private เท่านั้น)
  source/                     ไฟล์ต้นฉบับ ห้ามแก้
  chapters/NN.md              ข้อความรายบท สร้างจาก tools/ingest.mjs ห้ามแก้ด้วยมือ
  book.json                   ข้อมูลหนังสือ รายชื่อบท และสิทธิ์ (rights)
  notes/                      โน้ตหรือคัมภีร์เรื่องจากโปรเจกต์อื่น (ถ้ามี)
  cast.md                     รายชื่อตัวละคร (/cast-extract)
  characters/<id>/
    character.md              ★ แหล่งข้อมูลเดียวของตัวละคร (/character-build)
    avatar.png                ภาพตัวละคร (ถ้ามี) ใช้ทำ character card แบบ PNG
    knowledge/NN.md           ย่อหน้าที่ตัวละครปรากฏ สร้างจาก tools/knowledge.mjs
    check.md                  รายงาน QA (/character-check)
dist/<slug>/                  ผลส่งออก สร้างใหม่ได้เสมอ (ไม่เก็บใน git)
tools/                        ingest, knowledge, check, export (Node 20+)
templates/character.md        รูปแบบ character.md
vendor/story-reader/          ตัวแปลงไฟล์และตัวซ่อมภาษาไทยจาก story-reader (อัปเดตด้วย tools/sync-vendor.sh)
.claude/skills/               ingest, cast-extract, character-build, character-check
```

## ไปป์ไลน์
1. `/ingest <ไฟล์> <slug>` → `node tools/ingest.mjs` → chapters/
2. `/cast-extract <slug>` → cast.md
3. `/character-build <slug> <ตัวละคร>` → character.md → `tools/knowledge.mjs` → `tools/check.mjs` → `tools/export.mjs`
4. `/character-check <slug> <id>` → check.md (รายงานอย่างเดียว)

ปลายทางของ `tools/export.mjs`: `agents` (โฟลเดอร์ AGENTS.md ต่อตัวละคร), `ensemble` (ทุกตัวเป็น Claude Code subagent), `ollama` (Modelfile + create.sh), `card` (chara_card_v3 JSON/PNG), `web` (JSON สำหรับเว็บแชต ดู docs/web-chat.md)

## กติกาการดัดแปลง (ทุก skill ต้องทำตาม)
- ต้นฉบับใน chapters/ เป็นข้อยุติ ห้ามแต่งเหตุการณ์ ความสัมพันธ์ หรือนิสัยที่ไม่มีในเรื่อง ส่วนที่ตีความหรือเขียนใหม่ (greeting, scenario) ต้องบันทึกใน "หมายเหตุการดัดแปลง"
- คำพูดตัวอย่างต้องตรงตัวกับต้นฉบับ (`tools/check.mjs` ตรวจโดยไม่นับช่องว่าง) รวมคำท้องถิ่นและการสะกด
- ตัวละครรู้เรื่องถึงบท `knows_until` เท่านั้น
- ตัวละครอายุต่ำกว่า 18 ต้อง `minor: true` ตัวส่งออกจะใส่กฎห้ามเนื้อหาเชิงชู้สาวและทางเพศ
- กฎความปลอดภัยใน `systemPrompt()` ของ export.mjs (ยอมรับว่าเป็น AI เมื่อถูกถามจริงจัง, ออกจากบทบาทเมื่อผู้ใช้เดือดร้อนจริง) ห้ามลบ
- บุคคลจริง (ชีวประวัติ สารคดี บันทึกของคนที่ยังมีชีวิต) ห้ามทำเป็นตัวละครโดยไม่ถามผู้ใช้ก่อน

## ลิขสิทธิ์และ repo สองชุด
- `.git` → repo **public**: เฉพาะระบบ (ไฟล์นี้, README, tools/, templates/, vendor/, docs/, .claude/skills/, test/) `.gitignore` เป็นแบบ allowlist **ห้ามเพิ่มเนื้อหาหนังสือหรือตัวละครเข้า repo นี้**
- `.git-content` → repo **private**: `books/` ทั้งหมด ใช้ `tools/content-git.sh sync "ข้อความ"` (หรือคำสั่ง git อื่น ๆ, `clone` บนเครื่องใหม่)
- ก่อนนำเข้าหนังสือ ให้ถามผู้ใช้ว่ามีสิทธิ์ไหม (เป็นเจ้าของ ได้รับอนุญาต หรือเป็นงานสาธารณะ) แล้วบันทึกใน book.json ช่อง `rights` การเผยแพร่ตัวละครจากงานที่มีลิขสิทธิ์ของผู้อื่นต้องได้รับอนุญาต

## ทดสอบ
`npm test` (เร็ว ไม่ต้องใช้เครือข่าย) ถ้ามีหนังสือในเครื่อง `node tools/check.mjs <slug>` ต้องไม่มี ✗
