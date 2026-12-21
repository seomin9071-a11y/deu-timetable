import type { Catalog, Course, PlannedCourse, Requirement, SemesterDef, SemesterPlan } from '../types';
import { CATEGORY_META, findCurriculumCourse } from '../data';
import { checkCourse, limitCredits } from './check';
import { computeProgress } from './progress';
import { adviseCourse } from './prereq';
import { DAY_LABELS, coursesOverlap, fmtCredits } from './time';

/** 요일별 조건: 상관없음 / 공강 / 오전만(12시 전에 끝) / 오후만(12시부터) */
export type DayPref = 'any' | 'off' | 'am' | 'pm';

export interface RecOptions {
  /** 월~토 (6칸) */
  dayPrefs: DayPref[];
  /** 1교시(9시) 수업 피하기 */
  avoidFirst: boolean;
  /** 등교일을 줄이는 쪽으로 (이미 나오는 요일의 수업을 먼저) */
  fewerDays: boolean;
  /** 사이버강좌도 추천에 넣기 */
  includeOnline: boolean;
  /** 다음 학년 전공선택(같은 학기 개설)도 후보에 넣기 */
  includeUpper: boolean;
  /** 목표 학점 (신청학점 기준, 최대 신청학점을 넘지 않아요) */
  targetCredits: number;
}

export interface RecItem {
  course: Course;
  /** 왜 골랐는지 (예: "전공필수 · 2학년 2학기 권장") */
  reason: string;
}

export interface RecPlan {
  items: RecItem[];
  /** 추천 과목을 넣은 뒤 이 학기 신청학점 */
  limitTotal: number;
  /** 이 학기 학점 합계 (지도교수멘토링 포함) */
  total: number;
  /** 수업이 있는 요일 (사이버 제외) */
  days: number[];
  /** 이수구분별로 채운 학점 */
  fills: { label: string; credits: number }[];
}

export interface RecResult {
  plans: RecPlan[];
  notes: string[];
}

const NOON = 12 * 60;
const FIRST_PERIOD_END = 10 * 60;
const SCORED = new Set(['MAJOR_REQ', 'MAJOR_ELEC', 'COMMON', 'SERIES', 'BALANCE', 'AUTO']);
/** 영역 학점을 다 채우면 추천하지 않는 교양 */
const GE_LIMITED = new Set(['SERIES', 'BALANCE', 'AUTO']);

export const DEFAULT_DAY_PREFS: DayPref[] = ['any', 'any', 'any', 'any', 'any', 'off'];

/** 요일·시간 조건에 맞는지 (사이버·시간 없는 과목은 includeOnline일 때만) */
export function fitsTime(c: Course, o: RecOptions): boolean {
  if (c.slots.length === 0) return !!c.online && o.includeOnline;
  return c.slots.every((s) => {
    const pref = o.dayPrefs[s.day] ?? 'any';
    if (pref === 'off') return false;
    if (pref === 'am' && s.end > NOON) return false;
    if (pref === 'pm' && s.start < NOON) return false;
    if (o.avoidFirst && s.start < FIRST_PERIOD_END) return false;
    return true;
  });
}

const daysOf = (courses: Course[]) => [...new Set(courses.flatMap((c) => c.slots.map((s) => s.day)))].sort();

interface Input {
  catalog: Catalog | null;
  catalogEstimated: boolean;
  sem: SemesterDef;
  semesters: Record<string, SemesterPlan>;
  req: Requirement;
  requirementId: string;
  /** 이 학기 최대 신청학점 */
  maxCredits: number;
  opts: RecOptions;
}

/**
 * 조건에 맞춰 이 학기에 더 담을 과목 조합을 추천해요.
 * 지금 담긴 과목은 그대로 두고, 시간 충돌·학기당/1년당 과목 수·이미 들은 과목·최대 학점을 지키면서
 * 졸업요건에서 아직 모자란 영역부터 채워요. 서로 다른 조합을 최대 4개 돌려줘요.
 */
export function recommend({ catalog, catalogEstimated, sem, semesters, req, requirementId, maxCredits, opts }: Input): RecResult {
  const notes: string[] = [];
  if (!catalog) return { plans: [], notes: ['이 학기에 쓸 개설강좌 자료가 없어서 추천할 수 없어요.'] };
  if (catalogEstimated) notes.push(`${catalog.label}${catalog.label.endsWith("개설강좌") ? "" : " 개설강좌"}를 기준으로 한 예상이에요. 실제 개설 과목은 달라질 수 있어요.`);

  const here = semesters[sem.key]?.courses ?? [];
  const excluded = new Set(req.creditsExcludedFromLimit ?? []);
  const limit = Math.min(opts.targetCredits, maxCredits);
  const baseLimit = limitCredits(here, req);
  if (baseLimit >= limit) {
    return { plans: [], notes: [...notes, `이미 ${fmtCredits(baseLimit)}학점을 담아서 목표 ${limit}학점까지 더 넣을 자리가 없어요.`] };
  }

  const progress = computeProgress(req, semesters);
  const remainBase: Record<string, number> = {};
  for (const c of progress.categories) remainBase[c.id] = Math.max(0, c.min - c.done - c.planned);
  const missingRequired = new Set(
    progress.required.filter((r) => r.status === 'missing').flatMap((r) => r.code.split('/')),
  );
  const unmetAreas = (req.areaRules ?? [])
    .map((rule) => ({ rule, st: progress.areaRules.find((a) => a.id === rule.id) }))
    .filter(({ st }) => st && st.done + st.planned < st.minCount)
    .map(({ rule }) => rule);

  // 지도교수멘토링처럼 신청학점에서 빠지는 필수 과목은 분반이 지도교수마다 달라서 직접 담아야 해요
  for (const r of progress.required) {
    if (r.status !== 'missing' || !r.code.split('/').every((c) => excluded.has(c))) continue;
    const cur = findCurriculumCourse(r.code.split('/')[0]);
    if (cur?.year === sem.year && (cur.term == null || cur.term === sem.term) && catalog.courses.some((c) => c.code === cur.code))
      notes.push(`${r.name}은(는) 지도교수 분반으로 직접 담아 주세요.`);
  }

  const rules = { onePerYear: req.onePerYear, onePerSemester: req.onePerSemester, yearGated: req.yearGated };
  const eligible = catalog.courses.filter((c) => {
    if (!SCORED.has(c.category) || excluded.has(c.code)) return false;
    // 편람에 권장 학기가 정해진 과목은 그 학기에만 (예: 디지털시대의슬로리딩은 2학년 2학기)
    const curTerm = findCurriculumCourse(c.code)?.term;
    if (!sem.seasonal && curTerm != null && curTerm !== sem.term) return false;
    // 이미 다 채운 교양 영역은 더 듣지 않아도 돼요
    if (GE_LIMITED.has(c.category) && (remainBase[c.category] ?? 0) <= 0) return false;
    if (c.category.startsWith('MAJOR')) {
      // 전공은 편람에 있는 과목만, 그 학년까지 권장된 과목만
      const cur = findCurriculumCourse(c.code);
      // 윗학년 전공 포함을 켜면 다음 학년 전공선택까지 (전공을 미리 듣는 걸 막는 학칙은 없어요, 편람 p.26)
      const maxYear = opts.includeUpper && c.category === 'MAJOR_ELEC' ? sem.year + 1 : sem.year;
      if (!cur || (cur.year ?? 1) > maxYear) return false;
      // 앞 학년 전공필수(예: 1학년 자유전공 분반)는 전공필수 학점이 모자랄 때나 필수 과목일 때만
      if (c.category === 'MAJOR_REQ' && (cur.year ?? 1) < sem.year && !missingRequired.has(c.code) && (remainBase.MAJOR_REQ ?? 0) <= 0)
        return false;
    } else if ((c.year ?? 1) > sem.year) return false;
    // 공통교양은 아직 안 들은 필수 과목만
    if (c.category === 'COMMON' && !missingRequired.has(c.code)) return false;
    const chk = checkCourse(c, sem.key, semesters, rules);
    // 다른 학기에 이미 담은 과목도 빼요 (F·NP 재수강은 직접 담아 주세요)
    return !chk.added && !chk.otherSection && !chk.conflicts.length && !chk.takenIn.length && !chk.countLimit && !chk.tooEarly;
  });
  const pool = eligible.filter((c) => fitsTime(c, opts));
  // 요일·시간 조건 때문에 빠진 필수·전공필수 과목은 알려 줘요
  const inPool = new Set(pool.map((c) => c.code));
  const dropped = new Map<string, string>();
  for (const c of eligible) {
    if (inPool.has(c.code) || dropped.has(c.code)) continue;
    const onTime = findCurriculumCourse(c.code)?.year === sem.year;
    if (missingRequired.has(c.code) || (c.category === 'MAJOR_REQ' && onTime)) dropped.set(c.code, c.name);
  }
  if (dropped.size)
    notes.push(`요일·시간 조건에 맞는 분반이 없어서 뺀 필수 과목: ${[...dropped.values()].join(', ')}`);
  if (pool.length === 0) {
    return { plans: [], notes: [...notes, '조건에 맞는 과목이 없어요. 공강·오전/오후 조건을 조금 풀어 보세요.'] };
  }

  const usedBefore = new Map<string, number>();
  const plans: RecPlan[] = [];
  const seen = new Set<string>();
  const hereDays = new Set(daysOf(here));

  for (let attempt = 0; attempt < 6 && plans.length < 4; attempt++) {
    const remain = { ...remainBase };
    const chosen: RecItem[] = [];
    const chosenCodes = new Set<string>();
    const catCount: Record<string, number> = {};
    const areasHit = new Set<string>();
    let cur = baseLimit;
    const days = new Set(hereDays);

    for (;;) {
      let best: { c: Course; score: number; reason: string } | null = null;
      for (const c of pool) {
        if (chosenCodes.has(c.code)) continue;
        const credits = excluded.has(c.code) ? 0 : c.credits;
        if (cur + credits > limit) continue;
        if (chosen.some((x) => coursesOverlap(x.course, c))) continue;
        if (req.onePerSemester?.includes(c.category) && catCount[c.category]) continue;
        if (req.onePerYear?.includes(c.category) && catCount[c.category]) continue;
        const s = scoreCourse(c, { sem, semesters, requirementId, remain, missingRequired, unmetAreas, areasHit, req });
        // 졸업요건에 도움이 안 되는 과목은 빼고, 순위만 조건·다양성으로 조정해요
        if (s.score <= 0) continue;
        let score = s.score;
        if (opts.fewerDays) score -= 12 * c.slots.filter((sl, i, a) => !days.has(sl.day) && a.findIndex((x) => x.day === sl.day) === i).length;
        score -= 18 * (usedBefore.get(c.code) ?? 0);
        // 같은 점수면 학점이 큰 과목, 그다음 목록 순서
        if (!best || score > best.score || (score === best.score && c.credits > best.c.credits)) best = { c, score, reason: s.reason };
      }
      if (!best) break;
      const c = best.c;
      chosen.push({ course: c, reason: best.reason });
      chosenCodes.add(c.code);
      catCount[c.category] = (catCount[c.category] ?? 0) + 1;
      cur += excluded.has(c.code) ? 0 : c.credits;
      for (const sl of c.slots) days.add(sl.day);
      const fillCat = c.category in remain ? c.category : null;
      if (fillCat) remain[fillCat] = Math.max(0, remain[fillCat] - c.credits);
      if (c.area) areasHit.add(`${c.category}:${c.area}`);
      if (missingRequired.has(c.code)) missingRequired.delete(c.code);
    }

    // 다음 조합에서 덜 고르도록
    for (const x of chosen) usedBefore.set(x.course.code, (usedBefore.get(x.course.code) ?? 0) + 1);
    // 다음 시도에서 필수 과목은 다시 필수로 보이게
    for (const r of progress.required) if (r.status === 'missing') for (const code of r.code.split('/')) missingRequired.add(code);

    if (chosen.length === 0) break;
    const sig = chosen.map((x) => x.course.key).sort().join(',');
    if (seen.has(sig)) continue;
    seen.add(sig);

    const fillsMap = new Map<string, number>();
    for (const x of chosen) {
      const label = CATEGORY_META[x.course.category]?.label ?? x.course.category;
      fillsMap.set(label, (fillsMap.get(label) ?? 0) + x.course.credits);
    }
    const all = [...here, ...chosen.map((x) => x.course)];
    plans.push({
      items: chosen,
      limitTotal: cur,
      total: all.reduce((s, c) => s + c.credits, 0),
      days: daysOf(all),
      fills: [...fillsMap.entries()].map(([label, credits]) => ({ label, credits })),
    });
  }

  if (plans.length === 0)
    notes.push(`지금 ${fmtCredits(baseLimit)}학점이라 목표 ${limit}학점까지 ${fmtCredits(limit - baseLimit)}학점 남았는데, 조건에 맞춰 더 넣을 과목이 없어요.`);
  // 학점을 더 많이 채운 조합부터 (같으면 먼저 찾은 순서)
  plans.sort((a, b) => b.limitTotal - a.limitTotal);
  if (plans.length && plans[0].limitTotal < limit - 2)
    notes.push(
      `조건을 지키면서 목표 ${limit}학점까지 채울 과목이 부족해요. ${opts.includeUpper ? '' : '"윗학년 전공 포함"을 켜거나 '}요일 조건을 조금 풀거나 과목 목록에서 직접 골라 보세요.`,
    );
  if (plans.some((pl) => pl.items.some((it) => (findCurriculumCourse(it.course.code)?.year ?? 0) > sem.year)))
    notes.push('"미리 듣기" 과목은 윗학년 전공이에요. 막는 학칙은 없지만, 선수과목과 수강신청 화면의 수강 대상 제한을 확인해 주세요.');
  return { plans, notes };
}

interface ScoreCtx {
  sem: SemesterDef;
  semesters: Record<string, SemesterPlan>;
  requirementId: string;
  remain: Record<string, number>;
  missingRequired: Set<string>;
  unmetAreas: NonNullable<Requirement['areaRules']>;
  areasHit: Set<string>;
  req: Requirement;
}

/** 졸업요건에서 모자란 영역을 채울수록 높은 점수 */
function scoreCourse(c: Course, x: ScoreCtx): { score: number; reason: string } {
  const cur = findCurriculumCourse(c.code);
  const reasons: string[] = [];
  let score = 0;
  const left = (id: string) => x.remain[id] ?? 0;
  const label = CATEGORY_META[c.category]?.label ?? c.category;

  if (x.missingRequired.has(c.code)) {
    score += 100;
    reasons.push('아직 안 들은 필수 과목');
  }
  switch (c.category) {
    case 'MAJOR_REQ': {
      const onTime = cur?.year === x.sem.year;
      // 전공필수 학점을 다 채웠으면 초과분은 전공선택으로 넘어가요
      score += left('MAJOR_REQ') > 0 ? 40 + (onTime ? 20 : 10) : onTime ? 30 : 5;
      reasons.push(`${label}${cur?.year ? ` · ${cur.year}학년${cur.term ? ` ${cur.term}학기` : ''} 권장` : ''}`);
      break;
    }
    case 'MAJOR_ELEC': {
      const need = left('MAJOR_ELEC') > 0;
      // 전공선택도 다 채웠으면 초과분은 '그 밖의 학점'으로 가요. 그것까지 다 찼으면 추천하지 않아요
      if (!need && left('FREE') <= 0) return { score: 0, reason: '' };
      const ahead = (cur?.year ?? 0) > x.sem.year;
      // 제 학년 과목을 먼저, 윗학년 과목은 그다음에
      score += (need ? 30 : 8) + (cur?.year === x.sem.year ? 10 : ahead ? -4 : 0);
      reasons.push(
        `${label}${cur?.year ? ` · ${cur.year}학년${cur.term ? ` ${cur.term}학기` : ''} 권장` : ''}${ahead ? ' (미리 듣기)' : ''}${need ? '' : ' (전공 학점은 채움)'}`,
      );
      break;
    }
    case 'BALANCE':
    case 'SERIES':
    case 'AUTO': {
      const need = left(c.category) > 0;
      // 영역 학점을 다 채웠으면 추천하지 않아요
      if (!need) return { score: 0, reason: '' };
      score += c.category === 'AUTO' ? 22 : 25;
      const area = x.unmetAreas.find(
        (r) => !r.codes && r.category === c.category && c.area && r.areas.includes(c.area) && !x.areasHit.has(`${c.category}:${c.area}`),
      );
      if (area) {
        score += 20;
        reasons.push(area.name.startsWith(label) ? `${area.name} 조건` : `${label} · ${area.name} 조건`);
      } else reasons.push(`${label} · ${fmtCredits(left(c.category))}학점 남음`);
      break;
    }
    case 'COMMON':
      if (!reasons.length) reasons.push(label);
      break;
  }

  const ax = x.unmetAreas.find((r) => r.codes?.includes(c.code));
  if (ax) {
    score += 8;
    reasons.push('AX 마이크로디그리');
  }
  const advice = adviseCourse(c, x.sem.key, x.semesters, x.requirementId);
  if (advice.missing.length) {
    score -= 15;
    reasons.push(`먼저 들으면 좋은 과목: ${advice.missing.join(', ')}`);
  }
  return { score, reason: reasons.join(' · ') };
}

export const dayListLabel = (days: number[]) => days.map((d) => DAY_LABELS[d]).join('·');
