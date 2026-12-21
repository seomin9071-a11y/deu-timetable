import type { PlannedCourse, Requirement, SemesterDef, SemesterPlan } from '../types';
import { SEMESTERS } from '../data';

/** 동의대 4.5 만점 등급 (D 등급 없음, P/NP는 평점 계산에서 빠져요) */
export const GRADES: { id: string; point: number | null }[] = [
  { id: 'A+', point: 4.5 },
  { id: 'A0', point: 4.0 },
  { id: 'B+', point: 3.5 },
  { id: 'B0', point: 3.0 },
  { id: 'C+', point: 2.5 },
  { id: 'C0', point: 2.0 },
  { id: 'F', point: 0 },
  { id: 'P', point: null },
  { id: 'NP', point: null },
];
const POINT = new Map(GRADES.map((g) => [g.id, g.point]));

export const gradePoint = (g: string | undefined) => (g ? (POINT.get(g) ?? null) : null);
/** 학점을 받지 못한 등급 */
export const isFailed = (g: string | undefined) => g === 'F' || g === 'NP';

export interface Gpa {
  /** 평점평균 (등급 입력한 과목이 없으면 null) */
  gpa: number | null;
  /** 평점 계산에 들어간 학점 */
  gpaCredits: number;
  /** 성적이 입력된 과목 수 / 전체 과목 수 */
  graded: number;
  total: number;
}

export function computeGpa(courses: PlannedCourse[]): Gpa {
  let sum = 0;
  let credits = 0;
  let graded = 0;
  for (const c of courses) {
    if (c.grade) graded++;
    const p = gradePoint(c.grade);
    if (p == null || c.credits <= 0) continue;
    sum += p * c.credits;
    credits += c.credits;
  }
  return { gpa: credits > 0 ? sum / credits : null, gpaCredits: credits, graded, total: courses.length };
}

const fmtCreditsPlain = (n: number) => String(Math.round(n * 100) / 100);

/** 소수 둘째 자리까지 (반올림) */
export const fmtGpa = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

/** 바로 앞 정규학기 (계절학기는 건너뜀) */
export function previousRegular(sem: SemesterDef): SemesterDef | null {
  const regular = SEMESTERS.filter((s) => !s.seasonal);
  const i = regular.findIndex((s) => s.key === sem.key);
  if (i > 0) return regular[i - 1];
  if (i === 0) return null;
  // 계절학기: 그 학년의 1학기(여름) 또는 2학기(겨울)가 직전 정규학기
  return regular.find((s) => s.year === sem.year && s.term === (sem.term === 'S' ? 1 : 2)) ?? null;
}

export interface CreditLimit {
  max: number;
  /** 근거 설명 (예: "직전 학기 평점 4.12 → 최대 23학점") */
  reason?: string;
  prevKey?: string;
  prevGpa?: number;
  /** 직전 학기 성적이 아직 없을 때, 성적에 따라 늘어날 수 있는 최대 신청학점 (예: 23) */
  potential?: number;
}

/** 이 학기의 최대 신청학점: 직전 정규학기가 이수 완료이고 성적이 다 들어가 있으면 평점 기준 적용 */
export function creditLimitFor(sem: SemesterDef, semesters: Record<string, SemesterPlan>, req: Requirement): CreditLimit {
  if (sem.seasonal) return { max: req.maxCreditsSeasonal };
  const base = req.maxCreditsPerSemester;
  const prev = previousRegular(sem);
  const plan = prev ? semesters[prev.key] : undefined;
  const rules = [...(req.creditLimitByGpa ?? [])].sort((a, b) => b.minGpa - a.minGpa);
  // 직전 학기가 아직 계획 중이거나 성적이 없으면: 기본 학점이지만, 평점에 따라 늘어날 수 있다고 알려 줘요
  const unknown = (prevKey?: string): CreditLimit => {
    const top = rules[0];
    if (!prev || !top || top.max <= base) return { max: base, prevKey };
    const cond = `평점 ${fmtGpa(top.minGpa)} 이상${top.minCredits ? `(${top.minCredits}학점 이상 이수)` : ''}`;
    return {
      max: base,
      prevKey,
      potential: top.max,
      reason: `${prev.label} 성적이 아직 없어요 · ${cond}이면 최대 ${top.max}학점까지 신청할 수 있어요 (그 전엔 ${base}학점)`,
    };
  };
  if (!prev || !plan || plan.status !== 'done' || plan.courses.length === 0) return unknown();
  const g = computeGpa(plan.courses);
  if (g.gpa == null) return unknown(prev.key);
  // 성적표처럼 소수 둘째 자리로 맞춰서 비교
  const shown = Math.round(g.gpa * 100) / 100;
  // 직전 학기 이수학점 (F·NP 제외, 지도교수멘토링 등 신청학점에서 빠지는 과목 제외)
  const excluded = new Set(req.creditsExcludedFromLimit ?? []);
  const earned = plan.courses.reduce(
    (s, c) => s + (isFailed(c.grade) || excluded.has(c.code) ? 0 : c.credits),
    0,
  );
  const rule = rules.find((r) => shown >= r.minGpa && earned >= (r.minCredits ?? 0));
  const max = rule?.max ?? base;
  const partial = g.graded < g.total ? ` (성적 ${g.graded}/${g.total}과목 입력)` : '';
  const head = `${prev.label} 평점 ${fmtGpa(g.gpa)}${partial}`;
  let reason: string;
  if (!rules.length) reason = `${head} · 평점별 기준이 없어 기본 ${base}학점`;
  else if (rule) reason = `${head} · ${fmtCreditsPlain(earned)}학점 이수 → 성적 우수로 최대 ${max}학점까지 신청할 수 있어요`;
  else {
    const top = rules[0];
    const why =
      shown >= top.minGpa && top.minCredits && earned < top.minCredits
        ? `평점은 넘었지만 ${top.minCredits}학점 이상 이수해야 해요 (지금 ${fmtCreditsPlain(earned)}학점)`
        : `${fmtGpa(top.minGpa)} 이상이면 ${top.max}학점까지 늘어나요`;
    reason = `${head} → 최대 ${max}학점 · ${why}`;
  }
  return { max, prevKey: prev.key, prevGpa: g.gpa, reason };
}
