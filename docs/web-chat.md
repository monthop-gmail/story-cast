# แบบร่าง: เว็บแชตตัวละคร (ระยะถัดไป)

เป้าหมาย: ผู้อ่านเลือกตัวละครแล้วคุยได้บนเว็บ หน้าตาแบบเดียวกับ story-reader

## ข้อมูล
`node tools/export.mjs <slug> --target web` → `dist/<slug>/web/characters.json`
```json
{ "book": {"slug","title","author"}, "characters": [{"id","name","role","minor","greeting","system"}] }
```

## สถาปัตยกรรมที่เสนอ
```
เบราว์เซอร์ (PWA) ── POST /api/chat {book, id, messages} ──▶ Cloudflare Worker ──▶ LLM
                                                             │  ใส่ system จาก characters.json (ไม่ส่ง prompt ให้เบราว์เซอร์)
                                                             │  จำกัดอัตรา, ตัดประวัติยาว, ตรวจ minor
```
ตัวเลือก LLM:
| ทาง | ข้อดี | ข้อจำกัด |
|---|---|---|
| Claude API | ภาษาไทยและการสวมบทดีที่สุด | มีค่าใช้จ่ายต่อข้อความ ต้องเก็บ API key เป็น secret ของ Worker |
| Ollama บนเซิร์ฟเวอร์ทีม | ไม่มีค่า API | อยู่หลัง VPN: Worker สาธารณะเรียกไม่ถึง ต้องมี tunnel (เช่น Cloudflare Tunnel) และคุณภาพภาษาไทยด้อยกว่า |
| Workers AI | อยู่ใน Cloudflare เลย | ต้องทดสอบคุณภาพภาษาไทยก่อน |

## ต้องตัดสินใจก่อนทำ
- เปิดสาธารณะหรือเฉพาะทีม (Cloudflare Access)
- งบต่อเดือนและเพดานข้อความต่อผู้ใช้
- เก็บประวัติแชตไหม (ค่าเริ่มต้น: เก็บในเบราว์เซอร์เท่านั้น)
- เนื้อหาหนังสือที่มีลิขสิทธิ์: ใส่ใน Worker ได้เฉพาะงานที่มีสิทธิ์เผยแพร่
