#!/usr/bin/env node
// ตรวจ character.md แบบอัตโนมัติ (ส่วนที่ต้องใช้วิจารณญาณอยู่ใน skill /character-check)
//   node tools/check.mjs <slug> [id ...]
// - front matter ครบ, id ตรงโฟลเดอร์, knows_until มีจริง, ความสัมพันธ์ชี้ไปตัวละครที่มีอยู่
// - ทุกคำพูดใน “…” ของหัวข้อ "ตัวอย่างบทสนทนา" ต้องอยู่ใน chapters/ ตรงตัว (ไม่นับช่องว่าง)
//   และต้องไม่อยู่ในบทหลัง knows_until
// - การอ้างบท [NN] ต้องมีบทนั้นจริง
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { charDir, die, listCharacters, loadChapters, loadCharacter, QUOTE_RE, strip } from './lib.mjs';

const [slug, ...ids0] = process.argv.slice(2);
if (!slug) die('ใช้: node tools/check.mjs <slug> [id ...]');
const chapters = loadChapters(slug);
const byN = new Map(chapters.map((c) => [c.n, strip(c.text)]));
const all = listCharacters(slug);
const ids = ids0.length ? ids0 : all;
const REQUIRED = ['id', 'name', 'role', 'knows_until', 'language', 'greeting', 'scenario'];
const SECTIONS = ['ตัวตน', 'บุคลิก', 'วิธีพูด', 'ความทรงจำสำคัญ', 'สิ่งที่ไม่รู้หรือไม่พูด', 'ตัวอย่างบทสนทนา'];
let fails = 0;

for (const id of ids) {
  const { meta, sections } = loadCharacter(slug, id);
  const errs = [], warns = [];
  for (const k of REQUIRED) if (meta[k] === undefined || meta[k] === '') errs.push(`ไม่มี ${k}`);
  if (meta.id !== id) errs.push(`id "${meta.id}" ไม่ตรงชื่อโฟลเดอร์ "${id}"`);
  if (meta.minor === undefined) errs.push('ต้องระบุ minor: true/false');
  if (typeof meta.age === 'number' && meta.age < 18 && meta.minor !== true) errs.push(`อายุ ${meta.age} แต่ minor ไม่ใช่ true`);
  const limit = String(meta.knows_until ?? '');
  if (limit && !byN.has(limit.padStart(chapters[0].n.length, '0'))) errs.push(`knows_until "${limit}" ไม่มีบทนี้`);
  for (const s of SECTIONS) if (!sections[s]) errs.push(`ไม่มีหัวข้อ "## ${s}"`);
  for (const r of meta.relationships || []) if (r.id && !all.includes(r.id)) warns.push(`ความสัมพันธ์ชี้ไป ${r.id} ซึ่งยังไม่มีโฟลเดอร์ตัวละคร`);

  // อ้างบท
  for (const [s, body] of Object.entries(sections)) {
    for (const m of body.matchAll(/\[(\d{1,3})\]/g)) {
      const n = m[1].padStart(chapters[0].n.length, '0');
      if (!byN.has(n)) errs.push(`หัวข้อ "${s}" อ้างบท [${m[1]}] ซึ่งไม่มี`);
      else if (Number(n) > Number(limit)) errs.push(`หัวข้อ "${s}" อ้างบท [${m[1]}] ซึ่งเกิน knows_until (${limit})`);
    }
  }
  // คำพูดต้องตรงต้นฉบับ
  let quotes = 0;
  for (const line of (sections['ตัวอย่างบทสนทนา'] || '').split('\n')) {
    const ref = line.match(/\[(\d{1,3})\]/)?.[1]?.padStart(chapters[0].n.length, '0');
    for (const m of line.matchAll(QUOTE_RE)) {
      const q = strip(m[1] ?? m[2]); quotes++;
      const found = chapters.filter((c) => byN.get(c.n).includes(q)).map((c) => c.n);
      if (!found.length) errs.push(`คำพูดไม่พบในต้นฉบับ: “${(m[1] ?? m[2]).slice(0, 50)}”`);
      else if (ref && !found.includes(ref)) warns.push(`“${(m[1] ?? m[2]).slice(0, 30)}…” อ้าง [${ref}] แต่พบในบท ${found.join(', ')}`);
    }
  }
  if (quotes < 3) warns.push(`มีคำพูดจริงแค่ ${quotes} ประโยค (ควรมีอย่างน้อย 5 เพื่อให้จับน้ำเสียงได้)`);
  if (!existsSync(join(charDir(slug, id), 'knowledge', 'INDEX.md'))) warns.push('ยังไม่มี knowledge/ (รัน node tools/knowledge.mjs ' + slug + ' ' + id + ')');

  console.log(`${errs.length ? '✗' : '✓'} ${id}  (${quotes} คำพูด)`);
  for (const e of errs) console.log(`   ✗ ${e}`);
  for (const w of warns) console.log(`   ! ${w}`);
  fails += errs.length;
}
process.exit(fails ? 1 : 0);
