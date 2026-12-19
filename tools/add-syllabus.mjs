// 기존 개설강좌 JSON에 수업계획서 주소용 담당교원 번호(emp)를 붙여요.
// usage: node tools/add-syllabus.mjs <rows-file> <catalog.json>
// rows-file: "code|section|emp|grad" 한 줄씩 (또는 그 줄들을 담은 tool-result JSON)
import fs from 'node:fs';

const [rowsFile, catalogFile] = process.argv.slice(2);
let text = fs.readFileSync(rowsFile, 'utf8');
try {
  const j = JSON.parse(text);
  if (Array.isArray(j)) text = j.map((p) => p.text ?? '').join('');
  else if (typeof j === 'string') text = j;
} catch {}
const map = new Map();
for (const line of text.split(/\\n|\n/)) {
  const [code, section, emp, grad] = line.replace(/^"|"$/g, '').trim().split('|');
  if (/^\d{6}$/.test(code ?? '') && section && emp) map.set(`${code}-${section}`, { emp, grad });
}

const raw = fs.readFileSync(catalogFile, 'utf8');
const doc = JSON.parse(raw);
let hit = 0;
for (const c of doc.courses) {
  const m = map.get(`${c.code}-${c.section}`);
  if (!m) continue;
  c.emp = m.emp;
  if (m.grad && m.grad !== '01') c.grad = m.grad;
  else delete c.grad;
  hit++;
}
const body = JSON.stringify(doc).replace('"courses":[', '"courses":[\n').replace(/\},\{"code"/g, '},\n{"code"');
fs.writeFileSync(catalogFile, body + '\n');
console.log(catalogFile, 'rows', map.size, 'matched', hit, '/', doc.courses.length);
