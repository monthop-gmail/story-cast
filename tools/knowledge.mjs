#!/usr/bin/env node
// รวบรวมย่อหน้าที่ตัวละครปรากฏ (ตามชื่อและ aliases) → characters/<id>/knowledge/NN.md
// และสถิติการปรากฏ ใช้เป็น "ความทรงจำ" ให้ agent ค้นอ่านเอง (AGENTS.md / Claude Code)
//
//   node tools/knowledge.mjs <slug> [id ...]       ไม่ระบุ id = ทุกตัวละคร
//   node tools/knowledge.mjs <slug> --scan ชื่อ1,ชื่อ2   นับการปรากฏของชื่อในแต่ละบท (ช่วยตอน cast-extract)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { charDir, die, listCharacters, loadChapters, loadCharacter } from './lib.mjs';

const [slug, ...rest] = process.argv.slice(2);
if (!slug) die('ใช้: node tools/knowledge.mjs <slug> [id ...] | --scan ชื่อ1,ชื่อ2');
const chapters = loadChapters(slug);
const count = (text, names) => names.reduce((a, n) => a + text.split(n).length - 1, 0);

if (rest[0] === '--scan') {
  const names = (rest[1] || '').split(',').filter(Boolean);
  if (!names.length) die('ระบุชื่อ: --scan หนุ่ย,แม่,พี่มวล');
  console.log(['บท', ...names].join('\t'));
  for (const c of chapters) console.log([c.n, ...names.map((n) => count(c.text, [n]))].join('\t'));
  console.log(['รวม', ...names.map((n) => chapters.reduce((a, c) => a + count(c.text, [n]), 0))].join('\t'));
  process.exit(0);
}

const ids = rest.length ? rest : listCharacters(slug);
if (!ids.length) die(`ยังไม่มีตัวละครใน books/${slug}/characters/`);
const CONTEXT = 1; // ย่อหน้ารอบข้างที่เก็บมาด้วย

for (const id of ids) {
  const { meta } = loadCharacter(slug, id);
  const names = [meta.name, ...(meta.aliases || [])].filter((n) => n && n.length >= 2);
  const limit = meta.knows_until ?? chapters.at(-1).n;
  const out = join(charDir(slug, id), 'knowledge');
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const index = [];
  for (const c of chapters) {
    if (Number(c.n) > Number(limit)) break; // ไม่ให้รู้เหตุการณ์หลัง knows_until
    const keep = new Set();
    c.paras.forEach((p, i) => { if (count(p, names)) for (let k = i - CONTEXT; k <= i + CONTEXT; k++) keep.add(k); });
    const picked = [...keep].filter((k) => k >= 0 && k < c.paras.length).sort((a, b) => a - b);
    if (!picked.length) continue;
    let body = '', prev = -2;
    for (const k of picked) { body += (k !== prev + 1 && prev >= 0 ? '\n(…)\n\n' : '') + c.paras[k] + '\n\n'; prev = k; }
    writeFileSync(join(out, `${c.n}.md`), `# ${c.title}\n\n${body}`);
    index.push(`| [${c.n}](${c.n}.md) | ${c.title} | ${count(c.text, names)} |`);
  }
  writeFileSync(join(out, 'INDEX.md'),
    `# ความทรงจำของ${meta.name}: ย่อหน้าจากเรื่องที่${meta.name}ปรากฏ\n\n` +
    `ค้นจากชื่อ: ${names.join(', ')} · ถึงบท ${limit}\n\n| บท | ชื่อบท | ครั้งที่ถูกเอ่ยถึง |\n|---|---|---|\n${index.join('\n')}\n`);
  console.log(`✓ ${id}: ${index.length} บท → books/${slug}/characters/${id}/knowledge/`);
}
