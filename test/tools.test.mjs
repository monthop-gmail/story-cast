// ทดสอบเร็ว ไม่ใช้เครือข่ายและไม่ต้องมีหนังสือจริง: สร้างหนังสือจำลองใน books/zz-test แล้วลบทิ้ง
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, parseCharacter } from '../tools/lib.mjs';

const SLUG = 'zz-test';
const run = (args) => execFileSync('node', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const fail = (args) => { try { run(args); return null; } catch (e) { return e.stdout + e.stderr; } };
after(() => { rmSync(join(ROOT, 'books', SLUG), { recursive: true, force: true }); rmSync(join(ROOT, 'dist', SLUG), { recursive: true, force: true }); });

const TXT = 'ตอนที่ 1 : เริ่มต้น\n\nเช้านั้นแม่ตื่นก่อนทุกคน\n\n“ตื่นแล้วหรือลูก” แม่ถาม\n\n“ครับแม่” หนุ่ยตอบ\n\nตอนที่ 2 : ไร่\n\n“พักก่อน หายเหนื่อยค่อยไปต่อ” แม่บอก\n\nหนุ่ยขุดดินต่อ\n';
const CHAR = (quote, extra = '') => `---\nid: mae\nname: แม่\naliases: [อี่แม่]\nage: 45\nminor: false\nrole: แม่\nknows_until: "00"\nlanguage: ไทย\ngreeting: มาแล้วกา\nscenario: เจอกันในไร่\nrelationships:\n  - id: nui\n    name: หนุ่ย\n    relation: ลูก\n${extra}---\n\n## ตัวตน\nแม่ [00]\n\n## บุคลิก\nขยัน\n\n## วิธีพูด\nสั้น\n\n## ความทรงจำสำคัญ\n- [00] ตื่นเช้า\n\n## สิ่งที่ไม่รู้หรือไม่พูด\nอนาคต\n\n## ตัวอย่างบทสนทนา\n- [00] “${quote}” — ทักลูก\n`;

test('ingest TXT แบ่งบทตามหัวบท', () => {
  const f = join(tmpdir(), 'story-cast-test.txt'); writeFileSync(f, TXT);
  run(['tools/ingest.mjs', f, SLUG, '--title', 'ทดสอบ', '--force']);
  const book = JSON.parse(readFileSync(join(ROOT, 'books', SLUG, 'book.json'), 'utf8'));
  assert.equal(book.chapters.length, 2);
  assert.match(readFileSync(join(ROOT, 'books', SLUG, 'chapters', '01.md'), 'utf8'), /^# ตอนที่ 2 : ไร่/);
});

test('parseCharacter อ่าน front matter และหัวข้อ', () => {
  const c = parseCharacter(CHAR('ตื่นแล้วหรือลูก'));
  assert.equal(c.meta.name, 'แม่');
  assert.equal(c.meta.knows_until, '00');
  assert.match(c.sections['ตัวอย่างบทสนทนา'], /ตื่นแล้วหรือลูก/);
});

test('check ผ่านเมื่อคำพูดตรงต้นฉบับ และจับคำพูดที่แต่งขึ้น/เกินจุดเวลา', () => {
  const dir = join(ROOT, 'books', SLUG, 'characters', 'mae'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'character.md'), CHAR('ตื่นแล้วหรือ ลูก'));
  run(['tools/knowledge.mjs', SLUG, 'mae']);
  assert.ok(existsSync(join(dir, 'knowledge', '00.md')));
  assert.ok(!existsSync(join(dir, 'knowledge', '01.md')), 'ห้ามมีความรู้หลัง knows_until');
  assert.match(run(['tools/check.mjs', SLUG, 'mae']), /✓ mae/);
  writeFileSync(join(dir, 'character.md'), CHAR('แม่รักลูกที่สุดในโลก'));
  assert.match(fail(['tools/check.mjs', SLUG, 'mae']), /คำพูดไม่พบในต้นฉบับ/);
  writeFileSync(join(dir, 'character.md'), CHAR('ตื่นแล้วหรือลูก').replace('- [00] ตื่นเช้า', '- [02] ไปไร่'));
  assert.match(fail(['tools/check.mjs', SLUG, 'mae']), /ไม่มีบทนี้|เกิน knows_until|ซึ่งไม่มี/);
  writeFileSync(join(dir, 'character.md'), CHAR('ตื่นแล้วหรือลูก').replace('age: 45\nminor: false', 'age: 10\nminor: false'));
  assert.match(fail(['tools/check.mjs', SLUG, 'mae']), /minor/);
  writeFileSync(join(dir, 'character.md'), CHAR('ตื่นแล้วหรือลูก'));
});

test('export สร้างทุกปลายทาง และใส่กฎความปลอดภัย', () => {
  run(['tools/export.mjs', SLUG]);
  const d = join(ROOT, 'dist', SLUG);
  const agents = readFileSync(join(d, 'agents', 'mae', 'AGENTS.md'), 'utf8');
  assert.match(agents, /ยอมรับตรง ๆ/);
  assert.match(agents, /knowledge\//);
  assert.equal(readFileSync(join(d, 'agents', 'mae', 'CLAUDE.md'), 'utf8').trim(), '@AGENTS.md');
  assert.ok(JSON.parse(readFileSync(join(d, 'agents', 'mae', '.claude', 'settings.json'), 'utf8')).permissions.deny.includes('Bash'));
  assert.match(readFileSync(join(d, 'ensemble', '.claude', 'agents', 'mae.md'), 'utf8'), /^---\nname: mae\n/);
  const card = JSON.parse(readFileSync(join(d, 'cards', 'mae.json'), 'utf8'));
  assert.equal(card.spec, 'chara_card_v3');
  assert.equal(card.data.first_mes, 'มาแล้วกา');
  const web = JSON.parse(readFileSync(join(d, 'web', 'characters.json'), 'utf8'));
  assert.doesNotMatch(web.characters[0].system, /\[00\]/, 'แบบแชตต้องตัดเลขอ้างบท');
  assert.match(readFileSync(join(d, 'ollama', 'mae.Modelfile'), 'utf8'), /^FROM /);
});
