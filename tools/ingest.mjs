#!/usr/bin/env node
// แปลงเรื่องเล่า (PDF, EPUB, DOCX, TXT, MD, HTML, FB2) เป็น books/<slug>/chapters/NN.md + book.json
//
//   node tools/ingest.mjs <ไฟล์> <slug> [--title "ชื่อเรื่อง"] [--author "ผู้แต่ง"] [--heading "^ตอนที่"] [--force]
//
// --heading  regex ของหัวบทที่ใช้แบ่งไฟล์ (ค่าเริ่มต้น: ทุกหัวเรื่องที่ตรวจพบ)
// ใช้ตัวแปลงและตัวซ่อมภาษาไทยชุดเดียวกับ story-reader (vendor/story-reader/)
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { bookDir, die } from './lib.mjs';

const { values: opt, positionals: [file, slug] } = parseArgs({
  allowPositionals: true,
  options: { title: { type: 'string' }, author: { type: 'string' }, heading: { type: 'string' }, force: { type: 'boolean' } },
});
if (!file || !slug) die('ใช้: node tools/ingest.mjs <ไฟล์> <slug> [--title ..] [--author ..] [--heading regex] [--force]');
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) die('slug ใช้ได้เฉพาะ a-z 0-9 และ - (เช่น seasons-of-life)');
if (!existsSync(file)) die(`ไม่พบไฟล์ ${file}`);

const dir = bookDir(slug);
if (existsSync(join(dir, 'chapters')) && !opt.force) die(`books/${slug}/chapters มีอยู่แล้ว (ใช้ --force เพื่อแทนที่ — ตัวละครที่สร้างไว้ไม่ถูกลบ)`);

const ext = extname(file).slice(1).toLowerCase();
const buf = readFileSync(file);
let blocks, meta = {};

if (ext === 'pdf') {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const { reflowPages } = await import('../vendor/story-reader/reflow.js');
  const doc = await getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const vp = p.getViewport({ scale: 1 });
    pages.push({ width: vp.width, height: vp.height, items: (await p.getTextContent()).items });
  }
  const info = (await doc.getMetadata().catch(() => null))?.info || {};
  meta = { title: info.Title, author: info.Author };
  blocks = reflowPages(pages);
  await doc.destroy();
} else {
  // formats.js เขียนไว้สำหรับเบราว์เซอร์: เติม DOMParser และ mammoth ให้ Node
  const { DOMParser } = await import('linkedom');
  globalThis.DOMParser ??= DOMParser;
  const mammoth = (await import('mammoth')).default;
  // linkedom ต้องการเอกสาร HTML เต็ม (ไม่ใช่ส่วนย่อย) จึงห่อด้วย <html><body>
  globalThis.mammoth ??= {
    convertToHtml: async ({ arrayBuffer }) => {
      const r = await mammoth.convertToHtml({ buffer: Buffer.from(arrayBuffer) });
      return { ...r, value: `<!DOCTYPE html><html><head></head><body>${r.value}</body></html>` };
    },
  };
  const { convert, detectFormat } = await import('../vendor/story-reader/formats.js');
  const fmt = detectFormat({ name: basename(file), type: '' });
  if (!fmt || fmt === 'cbz') die(`ไม่รองรับไฟล์ .${ext} (รองรับ pdf epub docx txt md html fb2)`);
  const out = await convert(fmt, new Blob([buf]));
  meta = { title: out.title, author: out.author };
  blocks = out.blocks.filter((b) => b.type !== 'img');
}

// ---------------------------------------------------------------- แบ่งบท
const headRe = opt.heading ? new RegExp(opt.heading) : null;
const chapters = [{ title: '', paras: [] }];
for (const b of blocks) {
  const text = b.text.replace(/\s+/g, ' ').trim();
  if (!text) continue;
  if (b.type === 'h' && (!headRe || headRe.test(text))) { chapters.push({ title: text, paras: [] }); continue; }
  const cur = chapters.at(-1);
  if (b.type === 'h') cur.paras.push(`## ${text}`);
  else if (b.type === 's') cur.paras.push('* * *');
  else cur.paras.push(text);
}
if (!chapters[0].paras.length) chapters.shift();
else chapters[0].title ||= 'ส่วนนำ';
// ไม่มีหัวบทเลย → แบ่งเป็นส่วนละราว 12,000 ตัวอักษร
if (chapters.length === 1 && chapters[0].paras.join('').length > 20000) {
  const all = chapters.pop().paras; let cur = null, n = 0;
  for (const p of all) {
    if (!cur || n > 12000) { cur = { title: `ส่วนที่ ${chapters.length + 1}`, paras: [] }; chapters.push(cur); n = 0; }
    cur.paras.push(p); n += p.length;
  }
}

rmSync(join(dir, 'chapters'), { recursive: true, force: true });
mkdirSync(join(dir, 'chapters'), { recursive: true });
mkdirSync(join(dir, 'source'), { recursive: true });
const src = join('source', basename(file));
if (!existsSync(join(dir, src))) copyFileSync(file, join(dir, src));

const pad = String(chapters.length).length > 2 ? 3 : 2;
const list = chapters.map((c, i) => {
  const n = String(i).padStart(pad, '0');
  writeFileSync(join(dir, 'chapters', `${n}.md`), `# ${c.title}\n\n${c.paras.join('\n\n')}\n`);
  return { n, title: c.title, paragraphs: c.paras.length, chars: c.paras.join('').length };
});
const bookPath = join(dir, 'book.json');
const old = existsSync(bookPath) ? JSON.parse(readFileSync(bookPath, 'utf8')) : {};
const book = {
  ...old, slug,
  title: opt.title || old.title || meta.title || slug,
  author: opt.author || old.author || meta.author || '',
  source: src, format: ext, heading: opt.heading || null,
  ingested: new Date().toISOString().slice(0, 10), chapters: list,
};
writeFileSync(bookPath, JSON.stringify(book, null, 2) + '\n');

const chars = list.reduce((a, c) => a + c.chars, 0);
console.log(`✓ books/${slug}: ${list.length} บท, ${chars.toLocaleString()} ตัวอักษร`);
for (const c of list) console.log(`  ${c.n}  ${c.title.slice(0, 60)}  (${c.paragraphs} ย่อหน้า)`);
const broken = blocks.filter((b) => /ํา/.test(b.text)).length;
if (broken) console.log(`คำเตือน: พบ "นิคหิต+สระอา" ${broken} ย่อหน้า — สระอำในไฟล์อาจเสีย`);
