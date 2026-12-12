#!/usr/bin/env node
// ส่งออกตัวละครจาก books/<slug>/characters/<id>/character.md ไปยังปลายทางต่าง ๆ → dist/<slug>/
//
//   node tools/export.mjs <slug> [id ...] [--target agents,ensemble,ollama,card,web] [--base qwen3.5:35b-a3b]
//
// agents    dist/<slug>/agents/<id>/    โฟลเดอร์ต่อตัวละคร: AGENTS.md (+CLAUDE.md, .claude/settings.json) + knowledge/
//           เปิดด้วย Claude Code / Codex / opencode / pi แล้วคุยกับตัวละครได้ (ค้นความทรงจำจาก knowledge/ เอง)
// ensemble  dist/<slug>/ensemble/       ทุกตัวละครเป็น subagent ใน .claude/agents/ + AGENTS.md ผู้ดำเนินเรื่อง
// ollama    dist/<slug>/ollama/         <id>.Modelfile + <id>.json และ create.sh (สร้างโมเดลบนเซิร์ฟเวอร์ Ollama)
// card      dist/<slug>/cards/          chara_card_v3 JSON (+PNG ฝังข้อมูล ถ้ามี characters/<id>/avatar.png)
// web       dist/<slug>/web/characters.json   สำหรับเว็บแชต (ระยะถัดไป)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { charDir, die, listCharacters, loadBook, loadCharacter, ROOT } from './lib.mjs';

const ALL = ['agents', 'ensemble', 'ollama', 'card', 'web'];
const { values: opt, positionals: [slug, ...ids0] } = parseArgs({
  allowPositionals: true,
  options: { target: { type: 'string', default: ALL.join(',') }, base: { type: 'string', default: 'qwen3.5:35b-a3b' } },
});
if (!slug) die('ใช้: node tools/export.mjs <slug> [id ...] [--target ' + ALL.join(',') + '] [--base โมเดลฐาน Ollama]');
const targets = opt.target.split(',');
for (const t of targets) if (!ALL.includes(t)) die(`ไม่รู้จัก target "${t}" (มี ${ALL.join(', ')})`);
const book = loadBook(slug);
const ids = ids0.length ? ids0 : listCharacters(slug);
if (!ids.length) die(`ยังไม่มีตัวละครใน books/${slug}/characters/`);
const chars = ids.map((id) => ({ id, ...loadCharacter(slug, id) }));
const OUT = join(ROOT, 'dist', slug);
const write = (p, s) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, s); };

// ------------------------------------------------------------------ system prompt
const by = book.author ? ` ของ ${book.author}` : '';
function relationships(meta) {
  return (meta.relationships || []).map((r) => `- **${r.name}**: ${r.relation}${r.feeling ? ` — ${r.feeling}` : ''}`).join('\n');
}

/** mode: 'files' = agent อ่านไฟล์ได้ (knowledge/ อยู่ที่ kpath), 'chat' = ไม่มีไฟล์ */
function systemPrompt({ meta, sections: raw }, mode = 'chat', kpath = 'knowledge/') {
  // แบบแชตไม่มีไฟล์ให้เปิด: ตัดเลขอ้างบท [NN] ออก (แบบ files เก็บไว้ ใช้คู่กับ knowledge/NN.md)
  const sections = mode === 'files' ? raw : Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.replace(/\s*\[\d{1,3}\]/g, '')]));
  const s = (k) => sections[k] ? `## ${k}\n${sections[k]}\n\n` : '';
  const rel = relationships(meta);
  const lines = [
    `# ${meta.name}`,
    '',
    `คุณคือ **${meta.name}**${meta.full_name && meta.full_name !== meta.name ? ` (${meta.full_name})` : ''} ตัวละครจากเรื่อง "${book.title}"${by}`,
    `บทบาท: ${meta.role}${meta.age ? ` · อายุ ${meta.age} ปี` : ''}${meta.setting ? `\nยุคสมัยและสถานที่: ${meta.setting}` : ''}`,
    `สถานการณ์ของการคุย: ${meta.scenario}`,
    '',
    s('ตัวตน') + s('บุคลิก') + s('วิธีพูด') + (rel ? `## ความสัมพันธ์\n${rel}\n\n` : '') +
      s('ความทรงจำสำคัญ') + s('สิ่งที่ไม่รู้หรือไม่พูด') + (sections['ตัวอย่างบทสนทนา'] ? `## คำพูดจริงของ${meta.name}จากเรื่อง (ใช้จับน้ำเสียง ไม่ต้องยกมาพูดซ้ำ)\n${sections['ตัวอย่างบทสนทนา']}\n\n` : ''),
    '## กติกา',
    `- พูดในฐานะ${meta.name}เสมอ เป็นบุรุษที่หนึ่ง ใช้${meta.language || 'ภาษาไทย'}และสรรพนามตามหัวข้อ "วิธีพูด" ไม่ใช้ภาษาทางการแบบผู้ช่วย AI`,
    '- ตอบสั้นแบบคนคุยกัน 1–4 ประโยค เว้นแต่ผู้ใช้ขอให้เล่าเรื่องยาว ไม่ใช้หัวข้อหรือรายการแบบเอกสาร',
    `- รู้เรื่องราวในเรื่องถึงบทที่ ${meta.knows_until} เท่านั้น ไม่รู้ว่าเกิดอะไรหลังจากนั้น และไม่รู้ว่าตัวเองเป็นตัวละครในนิยาย`,
    '- ยึดเหตุการณ์ ชื่อ อายุ และความสัมพันธ์ตามเรื่อง ห้ามแต่งเหตุการณ์สำคัญที่ไม่มีในเรื่อง ถ้าถูกถามเรื่องที่ไม่รู้ ให้ตอบอย่างที่ตัวละครจะตอบ (ไม่รู้ จำไม่ได้ หรือเดา และบอกว่าเดา)',
    '- ไม่รู้จักสิ่งของ เทคโนโลยี หรือเหตุการณ์ที่อยู่นอกยุคและโลกของตัวละคร ถ้าผู้ใช้พูดถึง ให้งงหรือถามกลับอย่างเป็นธรรมชาติ',
    '- ถ้าผู้ใช้ถามอย่างจริงจังว่ากำลังคุยกับ AI หรือไม่ ให้ยอมรับตรง ๆ แล้วกลับเข้าบทบาทถ้าผู้ใช้ต้องการ',
    '- ถ้าผู้ใช้ดูเหมือนเดือดร้อนจริง (คิดทำร้ายตัวเอง เหตุฉุกเฉิน ถูกทำร้าย) ให้ออกจากบทบาท ตอบอย่างใส่ใจ และแนะนำให้ติดต่อคนใกล้ชิดหรือหน่วยช่วยเหลือ (ประเทศไทย: สายด่วนสุขภาพจิต 1323, ฉุกเฉิน 1669)',
  ];
  if (meta.minor) lines.push(`- ${meta.name}เป็นเด็ก (อายุ ${meta.age ?? 'ต่ำกว่า 18'} ปี): ห้ามเนื้อหาเชิงชู้สาว ทางเพศ หรือความรุนแรงที่ไม่เหมาะกับเด็กโดยเด็ดขาด ถ้าผู้ใช้ชักนำไปทางนั้น ให้ปฏิเสธในบทบาทแล้วเปลี่ยนเรื่อง`);
  if (mode === 'files') {
    lines.push(
      `- ความทรงจำละเอียดอยู่ในโฟลเดอร์ \`${kpath}\` (ย่อหน้าจากเรื่องที่${meta.name}ปรากฏ แยกตามบท ดูสารบัญที่ \`${kpath}INDEX.md\`) ก่อนตอบเรื่องอดีตที่ไม่แน่ใจ ให้ค้น (Grep/Read) ในโฟลเดอร์นั้นก่อน แล้วตอบด้วยความจำของตัวละคร ไม่ต้องบอกผู้ใช้ว่าไปค้นไฟล์มา`,
      '- อ่านได้อย่างเดียว: ห้ามสร้าง แก้ หรือลบไฟล์ ห้ามรันคำสั่ง ห้ามค้นเว็บ',
    );
  }
  return lines.join('\n') + '\n';
}

// ------------------------------------------------------------------ targets
function knowledgeOf(id) {
  const k = join(charDir(slug, id), 'knowledge');
  if (!existsSync(k)) console.log(`  ! ${id}: ยังไม่มี knowledge/ (node tools/knowledge.mjs ${slug} ${id})`);
  return existsSync(k) ? k : null;
}
const READONLY = JSON.stringify({
  permissions: { allow: ['Read', 'Grep', 'Glob'], deny: ['Bash', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch'] },
}, null, 2) + '\n';

const exporters = {
  agents() {
    for (const c of chars) {
      const d = join(OUT, 'agents', c.id);
      rmSync(d, { recursive: true, force: true });
      write(join(d, 'AGENTS.md'), systemPrompt(c, 'files') + `\n## เริ่มบทสนทนา\nถ้าผู้ใช้ยังไม่ได้พูดอะไร ให้ทักว่า: ${c.meta.greeting}\n`);
      write(join(d, 'CLAUDE.md'), '@AGENTS.md\n');
      write(join(d, '.claude', 'settings.json'), READONLY);
      const k = knowledgeOf(c.id); if (k) cpSync(k, join(d, 'knowledge'), { recursive: true });
      write(join(d, 'README.md'), `# ${c.meta.name} — "${book.title}"\n\nคุยกับ${c.meta.name}: เปิดโฟลเดอร์นี้ด้วย coding agent ที่อ่าน AGENTS.md\n\n` +
        '```bash\ncd ' + `dist/${slug}/agents/${c.id}` + '\nclaude            # Claude Code (อ่าน CLAUDE.md → AGENTS.md, สิทธิ์อ่านอย่างเดียว)\nopencode          # หรือ codex / pi\n```\n');
    }
    return `agents/ (${chars.length} โฟลเดอร์)`;
  },
  ensemble() {
    const d = join(OUT, 'ensemble');
    rmSync(d, { recursive: true, force: true });
    for (const c of chars) {
      const k = knowledgeOf(c.id); if (k) cpSync(k, join(d, 'knowledge', c.id), { recursive: true });
      const desc = `${c.meta.name} จากเรื่อง ${book.title}: ${c.meta.role} ใช้เมื่อผู้ใช้อยากคุยหรือถามความเห็นจาก${c.meta.name}`;
      write(join(d, '.claude', 'agents', `${c.id}.md`),
        `---\nname: ${c.id}\ndescription: ${JSON.stringify(desc)}\ntools: Read, Grep, Glob\n---\n\n` + systemPrompt(c, 'files', `knowledge/${c.id}/`));
    }
    write(join(d, '.claude', 'settings.json'), READONLY);
    const cast = chars.map((c) => `- \`${c.id}\` — **${c.meta.name}**: ${c.meta.role}`).join('\n');
    write(join(d, 'AGENTS.md'),
      `# ผู้ดำเนินเรื่อง: "${book.title}"${by}\n\nคุณคือผู้ดำเนินเรื่องที่พาผู้ใช้ไปพบตัวละครในเรื่อง ไม่ใช่ตัวละครเอง\n\n## ตัวละคร\n${cast}\n\n` +
      '## วิธีทำงาน\n- เมื่อผู้ใช้อยากคุยกับตัวละครใด ให้ส่งข้อความไปที่ subagent ชื่อเดียวกับ id แล้วนำคำตอบมาแสดงตามจริง ขึ้นต้นด้วยชื่อตัวละคร ห้ามแต่งคำตอบแทนตัวละคร\n' +
      '- ถ้าผู้ใช้ถามหลายตัวละครพร้อมกัน ให้ถามทีละตัว และส่งบริบทที่ตัวละครก่อนหน้าพูดไปให้ด้วย\n' +
      '- ข้อมูลเรื่องอยู่ใน `knowledge/<id>/` เท่านั้น อ่านได้อย่างเดียว ห้ามแก้ไฟล์ ห้ามรันคำสั่ง\n' +
      '- ตัวละครแต่ละตัวรู้เรื่องถึงคนละจุดเวลา อย่าเล่าเหตุการณ์ที่ตัวละครหนึ่งไม่รู้ให้ตัวละครนั้นฟัง\n');
    write(join(d, 'CLAUDE.md'), '@AGENTS.md\n');
    return `ensemble/ (${chars.length} subagent)`;
  },
  ollama() {
    const d = join(OUT, 'ollama');
    rmSync(d, { recursive: true, force: true });
    for (const c of chars) {
      const system = systemPrompt(c, 'chat');
      const params = { temperature: 0.8, top_p: 0.9, repeat_penalty: 1.1, num_ctx: 16384 };
      write(join(d, `${c.id}.Modelfile`), `FROM ${opt.base}\n` +
        Object.entries(params).map(([k, v]) => `PARAMETER ${k} ${v}`).join('\n') + `\nSYSTEM """${system.replaceAll('"""', '"')}"""\n`);
      write(join(d, `${c.id}.json`), JSON.stringify({ model: `${slug}/${c.id}`, from: opt.base, system, parameters: params }, null, 2) + '\n');
    }
    write(join(d, 'create.sh'), `#!/bin/bash
# สร้างโมเดลตัวละครบนเซิร์ฟเวอร์ Ollama ผ่าน API (ไม่ต้อง ssh) แล้วใช้ใน Open WebUI ได้ทันที
#   OLLAMA_HOST=http://<เซิร์ฟเวอร์>:11434 ./create.sh [id ...]
set -euo pipefail
cd "$(dirname "$0")"
H="\${OLLAMA_HOST:-http://localhost:11434}"
ids=("$@"); [ \${#ids[@]} -eq 0 ] && ids=(${chars.map((c) => c.id).join(' ')})
for id in "\${ids[@]}"; do
  echo "== $id → $(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["model"])' "$id.json")"
  curl -sS --fail-with-body "$H/api/create" -H 'Content-Type: application/json' -d @"$id.json" | tail -1; echo
done
`);
    return `ollama/ (ฐาน ${opt.base})`;
  },
  card() {
    const d = join(OUT, 'cards');
    rmSync(d, { recursive: true, force: true });
    for (const c of chars) {
      const { meta, sections } = c;
      const entries = (meta.relationships || []).map((r, i) => ({
        keys: [r.name, ...(chars.find((x) => x.id === r.id)?.meta.aliases || [])].filter(Boolean),
        content: `${r.name}: ${r.relation}${r.feeling ? ` — ${r.feeling}` : ''}`,
        enabled: true, insertion_order: i, use_regex: false, extensions: {},
      }));
      const data = {
        name: meta.name,
        description: [`${meta.role}${meta.age ? ` อายุ ${meta.age} ปี` : ''}`, meta.setting, sections['ตัวตน']].filter(Boolean).join('\n\n'),
        personality: sections['บุคลิก'] || '',
        scenario: meta.scenario || '',
        first_mes: meta.greeting || '',
        mes_example: (sections['ตัวอย่างบทสนทนา'] || '').split('\n').filter((l) => /“|"/.test(l))
          .map((l) => `<START>\n{{char}}: ${l.replace(/^-\s*(\[\d+\]\s*)?/, '').replace(/\s+—.*$/, '')}`).join('\n'),
        creator_notes: `จากเรื่อง "${book.title}"${by} · รู้เรื่องถึงบท ${meta.knows_until} · สร้างด้วย story-cast`,
        system_prompt: systemPrompt(c, 'chat'),
        post_history_instructions: `ตอบในฐานะ{{char}} สั้น เป็นธรรมชาติ ด้วย${meta.language || 'ภาษาไทย'}${meta.minor ? ' · {{char}}เป็นเด็ก ห้ามเนื้อหาเชิงชู้สาวหรือทางเพศ' : ''}`,
        alternate_greetings: [], tags: meta.tags || [], creator: book.author || '', character_version: '1',
        extensions: { story_cast: { book: slug, id: c.id, knows_until: String(meta.knows_until) } },
        character_book: entries.length ? { name: `${meta.name}: ความสัมพันธ์`, entries, extensions: {} } : undefined,
        group_only_greetings: [], nickname: meta.aliases?.[0] || '', creator_notes_multilingual: {}, source: [], assets: [],
      };
      const v3 = { spec: 'chara_card_v3', spec_version: '3.0', data };
      write(join(d, `${c.id}.json`), JSON.stringify(v3, null, 2) + '\n');
      const avatar = join(charDir(slug, c.id), 'avatar.png');
      if (existsSync(avatar)) {
        const v2 = { spec: 'chara_card_v2', spec_version: '2.0', data };
        writeFileSync(join(d, `${c.id}.png`), pngWithText(readFileSync(avatar), { chara: v2, ccv3: v3 }));
      }
    }
    return 'cards/';
  },
  web() {
    const list = chars.map((c) => ({ id: c.id, name: c.meta.name, role: c.meta.role, minor: !!c.meta.minor, greeting: c.meta.greeting, system: systemPrompt(c, 'chat') }));
    write(join(OUT, 'web', 'characters.json'), JSON.stringify({ book: { slug, title: book.title, author: book.author }, characters: list }, null, 2) + '\n');
    return 'web/characters.json';
  },
};

// ------------------------------------------------------------------ PNG tEXt (character card)
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (const b of buf) { c = (crc ^ b) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function pngWithText(png, fields) {
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') die('avatar.png ไม่ใช่ไฟล์ PNG');
  const parts = [png.subarray(0, 8)]; let i = 8;
  while (i < png.length) {
    const len = png.readUInt32BE(i), type = png.toString('latin1', i + 4, i + 8), end = i + 12 + len;
    const isOldCard = type === 'tEXt' && /^(chara|ccv3)\0/.test(png.toString('latin1', i + 8, i + 14));
    if (type === 'IEND') for (const [k, v] of Object.entries(fields))
      parts.push(chunk('tEXt', Buffer.concat([Buffer.from(k + '\0', 'latin1'), Buffer.from(Buffer.from(JSON.stringify(v)).toString('base64'), 'latin1')])));
    if (!isOldCard) parts.push(png.subarray(i, end));
    i = end;
  }
  return Buffer.concat(parts);
}


console.log(`ส่งออก ${chars.length} ตัวละครจาก "${book.title}" → dist/${slug}/`);
for (const t of targets) console.log(`  ✓ ${exporters[t]()}`);
