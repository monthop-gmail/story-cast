// ตัวช่วยร่วมของเครื่องมือใน tools/
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const bookDir = (slug) => join(ROOT, 'books', slug);
export const charDir = (slug, id) => join(bookDir(slug), 'characters', id);

export function die(msg) { console.error(msg); process.exit(1); }

export function loadBook(slug) {
  const p = join(bookDir(slug), 'book.json');
  if (!existsSync(p)) die(`ไม่พบ books/${slug}/book.json — รัน ingest ก่อน`);
  return JSON.parse(readFileSync(p, 'utf8'));
}

/** [{n, title, text, paras:[...]}] */
export function loadChapters(slug) {
  const dir = join(bookDir(slug), 'chapters');
  return readdirSync(dir).filter((f) => /^\d+\.md$/.test(f)).sort().map((f) => {
    const text = readFileSync(join(dir, f), 'utf8');
    const lines = text.split('\n');
    return {
      n: f.replace('.md', ''), file: f,
      title: (lines.find((l) => l.startsWith('# ')) || '').slice(2).trim(),
      text, paras: lines.filter((l) => l.trim() && !l.startsWith('#')),
    };
  });
}

/** อ่าน character.md: front matter (YAML) + หัวข้อ ## เป็น sections */
export function loadCharacter(slug, id) {
  const p = join(charDir(slug, id), 'character.md');
  if (!existsSync(p)) die(`ไม่พบ books/${slug}/characters/${id}/character.md`);
  return parseCharacter(readFileSync(p, 'utf8'), p);
}

export function parseCharacter(src, where = 'character.md') {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) die(`${where}: ต้องขึ้นต้นด้วย front matter ระหว่าง --- กับ ---`);
  const meta = YAML.parse(m[1]) || {};
  const sections = {};
  let cur = null;
  for (const line of m[2].split('\n')) {
    const h = line.match(/^## (.+?)\s*$/);
    if (h) { cur = h[1]; sections[cur] = ''; continue; }
    if (cur) sections[cur] += line + '\n';
  }
  for (const k of Object.keys(sections)) sections[k] = sections[k].trim();
  return { meta, sections, raw: src };
}

export function listCharacters(slug) {
  const dir = join(bookDir(slug), 'characters');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((d) => existsSync(join(dir, d, 'character.md'))).sort();
}

/** คำพูดในเครื่องหมายคำพูด “…” หรือ "…" */
export const QUOTE_RE = /“([^”]+)”|"([^"]+)"/g;
export const strip = (s) => s.replace(/\s+/g, '');
