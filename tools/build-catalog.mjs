// Build src/data/catalogs/<year>-<term>.json from a DAP 수업계획서조회 dump.
// usage: node tools/build-catalog.mjs <dump-file> <year> <term> <out.json>
// The dump is either plain text or a saved tool-result JSON ([{type,text}]) whose text holds
// "<<BEGIN>>" ... "<<END>>" around a JSON object {ai:{rows,total}, free:{...}, all:{...}};
// each row is "code|section|name|professor|time|emp|grad" (emp/grad: 수업계획서 주소용, 없어도 됨).
import fs from 'node:fs';
import path from 'node:path';

const [dump, year, term, out] = process.argv.slice(2);
const project = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const curriculum = JSON.parse(fs.readFileSync(path.join(project, 'src/data/curriculum/2026.json'), 'utf8'));
const cur = new Map(curriculum.courses.map((c) => [c.code, c]));
const GE = new Set(['COMMON', 'SERIES', 'BALANCE', 'AUTO']);
const MENTORING = /^1001(4[3-9]|50)$/;
const DEPT = { ai: '인공지능학과', free: '소프트웨어융합대학(자유전공)', all: '교양' };

let text = fs.readFileSync(dump, 'utf8');
try {
  const j = JSON.parse(text);
  if (Array.isArray(j)) text = j.map((p) => p.text ?? '').join('');
} catch {}
const m = text.match(/<<BEGIN>>([\s\S]*)<<END>>/);
if (!m) throw new Error('no BEGIN/END markers');
let payload = m[1];
if (payload.includes('\\"')) payload = JSON.parse(`"${payload}"`); // unescape if double-encoded
const data = JSON.parse(payload);

const deptCodes = new Set([...data.ai.rows, ...data.free.rows].map((r) => r.split('|')[0]));
const seen = new Set();
const courses = [];
const counts = {};
for (const group of ['ai', 'free', 'all']) {
  for (const row of data[group].rows) {
    const [code, section, name, professor, time, emp, grad] = row.split('|').map((s) => s.trim());
    const cat = cur.get(code)?.category;
    if (group === 'all') {
      if (!GE.has(cat)) continue; // 전체 목록에서는 교양만
      if (MENTORING.test(code)) continue; // 멘토링은 학과 배정 분반만
      if (cat === 'COMMON' && deptCodes.has(code)) continue; // 공통교양은 학과 배정 분반이 있으면 그것만
    }
    const key = `${code}-${section}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = { code, section, name, dept: DEPT[group] };
    if (professor) c.professor = professor;
    if (time) c.time = time;
    if (!/\[/.test(time ?? '')) c.online = true;
    if (emp) c.emp = emp; // 수업계획서 주소용 담당교원 번호
    if (grad && grad !== '01') c.grad = grad;
    courses.push(c);
    counts[c.dept] = (counts[c.dept] ?? 0) + 1;
  }
}

const doc = {
  id: `${year}-${term}`,
  label: `${year}-${term}학기 개설강좌`,
  year: +year,
  term: +term,
  source: `DAP 수업계획서조회 (${new Date().toISOString().slice(0, 10)} 수집) · 인공지능학과/소프트웨어융합대학(자유전공) 개설 ${data.ai.rows.length + data.free.rows.length}건 + 전체 ${data.all.total}건 중 교양`,
  note: '교양 분반 중에는 특정 학과·단과대 전용 분반이 있을 수 있어요. 수강신청 전에 포털에서 확인하세요.',
  courses,
};
const body = JSON.stringify(doc).replace('"courses":[', '"courses":[\n').replace(/\},\{"code"/g, '},\n{"code"');
fs.writeFileSync(out, body + '\n');
console.log(out, counts, 'total', courses.length, 'online', courses.filter((c) => c.online).length);

