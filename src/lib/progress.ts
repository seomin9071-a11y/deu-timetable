import type { PlannedCourse, Requirement, SemesterDef, SemesterPlan } from '../types';
import { SEMESTERS } from '../data';
import { computeGpa, isFailed, type Gpa } from './grades';

export interface Amount {
  done: number;
  planned: number;
}

export interface CategoryProgress extends Amount {
  id: string;
  name: string;
  min: number;
  /** 다른 그룹 초과분으로 채운 경우 내역 (예: 일반선택 과목 3 · 교양 초과 2) */
  parts?: { label: string; credits: number }[];
  description?: string[];
  /** 영역별 학점 (균형교양처럼 영역 조건이 있는 이수구분) */
  areas?: (Amount & { area: string })[];
  /** 학년마다 1과목만 신청 가능한 이수구분 (자율교양): 학년별로 담은 과목 */
  perYear?: { year: number; name: string; done: boolean }[];
}

export interface RequiredStatus {
  code: string;
  name: string;
  status: 'done' | 'planned' | 'missing';
  semKey?: string;
}

export interface AreaRuleStatus {
  id: string;
  name: string;
  /** 영역 조건이 붙는 이수구분 (예: BALANCE). 과목 목록으로 정한 조건이면 없음 */
  category?: string;
  minCount: number;
  done: number;
  planned: number;
}

export interface Progress {
  total: Amount & { min: number };
  categories: CategoryProgress[];
  groups: (Amount & { id: string; name: string; min: number })[];
  required: RequiredStatus[];
  areaRules: AreaRuleStatus[];
  retakes: number;
  /** 졸업요건 영역에 없는 이수구분 학점 (총 학점에만 반영) */
  uncategorized: number;
  /** 이수 완료 학기 전체 평점평균 (재수강은 나중 성적만) */
  gpa: Gpa;
}

/**
 * 졸업요건 대비 진행 상황 계산.
 * - "이수 완료" 학기의 과목은 done, 나머지는 planned
 * - 같은 학수번호를 여러 번 담으면(재수강) 학점은 한 번만 계산
 */
export function computeProgress(req: Requirement, semesters: Record<string, SemesterPlan>): Progress {
  const chosen = new Map<string, { c: PlannedCourse; done: boolean; sem: SemesterDef }>();
  let retakes = 0;

  for (const sem of SEMESTERS) {
    const plan = semesters[sem.key];
    if (!plan) continue;
    const done = plan.status === 'done';
    for (const c of plan.courses) {
      const prev = chosen.get(c.code);
      if (prev) {
        retakes++;
        // 이미 이수한 과목을 다시 계획한 경우엔 이수 기록 유지 (F·NP였다면 재수강 계획으로 대체), 그 외엔 나중 학기로 대체
        if (prev.done && !done && !isFailed(prev.c.grade)) continue;
      }
      chosen.set(c.code, { c, done, sem });
    }
  }

  const raw: Record<string, Amount> = {};
  const catIds = new Set(req.categories.map((c) => c.id));
  const fallback = catIds.has('FREE') ? 'FREE' : null;
  let uncategorized = 0;
  const total: Amount = { done: 0, planned: 0 };

  // fillCodes 영역(예: AX 마이크로디그리)을 먼저 채울 과목 — 이수 완료 우선.
  // 전공필수는 반드시 들어야 하는 과목이라 옮기지 않아요 (전필 칸이 비게 되므로).
  const fillers = req.categories.filter((rc) => rc.fillCodes?.length);
  const fillTarget = new Map<string, string>();
  if (fillers.length) {
    const order = [...chosen.values()]
      // F·NP로 이수한 과목은 학점이 없어서 자리를 차지하지 않아요
      .filter(({ c, done }) => c.category !== 'MAJOR_REQ' && !(done && isFailed(c.grade)))
      .sort((a, b) => Number(b.done) - Number(a.done));
    const filled: Record<string, number> = {};
    for (const rc of fillers) filled[rc.id] = 0;
    for (const { c } of order) {
      const rc = fillers.find((f) => f.fillCodes!.includes(c.code) && filled[f.id] < f.min);
      if (!rc) continue;
      fillTarget.set(c.code, rc.id);
      filled[rc.id] += c.credits;
    }
  }

  for (const { c, done } of chosen.values()) {
    // F·NP는 학점을 받지 못해요
    if (done && isFailed(c.grade)) continue;
    const field = done ? 'done' : 'planned';
    total[field] += c.credits;
    const own = fillTarget.get(c.code) ?? c.category;
    const cat = catIds.has(own) ? own : fallback;
    if (!cat) {
      uncategorized += c.credits;
      continue;
    }
    raw[cat] ??= { done: 0, planned: 0 };
    raw[cat][field] += c.credits;
  }

  // 영역별 계산 + 초과분 이월(overflowTo)
  const cats: CategoryProgress[] = req.categories.map((rc) => ({
    id: rc.id,
    name: rc.name,
    min: rc.min,
    done: raw[rc.id]?.done ?? 0,
    planned: raw[rc.id]?.planned ?? 0,
  }));
  const byId = new Map(cats.map((c) => [c.id, c]));
  for (const rc of req.categories) {
    if (!rc.overflowTo) continue;
    const cat = byId.get(rc.id)!;
    const target = byId.get(rc.overflowTo);
    if (!target) continue;
    const sum = cat.done + cat.planned;
    if (sum <= cat.min) continue;
    const doneEx = Math.max(0, cat.done - cat.min);
    const plannedEx = sum - cat.min - doneEx;
    cat.done -= doneEx;
    cat.planned -= plannedEx;
    target.done += doneEx;
    target.planned += plannedEx;
  }

  const groups = (req.groups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    min: g.min,
    done: g.categories.reduce((s, id) => s + (raw[id]?.done ?? 0), 0),
    planned: g.categories.reduce((s, id) => s + (raw[id]?.planned ?? 0), 0),
  }));

  // 그룹 최소 학점을 넘긴 초과분을 받아 주는 영역 (그 밖의 학점 = 일반선택 과목 + 교양·전공 초과)
  for (const rc of req.categories) {
    if (!rc.absorbsSurplusOf?.length) continue;
    const cat = byId.get(rc.id)!;
    cat.description = rc.description;
    const parts = [{ label: '일반선택 과목', credits: cat.done + cat.planned }];
    for (const gid of rc.absorbsSurplusOf) {
      const g = groups.find((x) => x.id === gid);
      if (!g) continue;
      const sum = g.done + g.planned;
      if (sum <= g.min) continue;
      const doneEx = Math.max(0, g.done - g.min);
      const plannedEx = sum - g.min - doneEx;
      cat.done += doneEx;
      cat.planned += plannedEx;
      parts.push({ label: `${g.name.replace(/ ?합계.*$/, '')} 초과`, credits: doneEx + plannedEx });
    }
    cat.parts = parts;
  }
  for (const rc of req.categories) if (rc.description && !byId.get(rc.id)!.description) byId.get(rc.id)!.description = rc.description;

  const required: RequiredStatus[] = (req.requiredCourses ?? []).map((rc) => {
    const hits = rc.codes
      .map((code) => chosen.get(code))
      .filter((h): h is NonNullable<typeof h> => h != null && !(h.done && isFailed(h.c.grade)));
    const hit = hits.find((h) => h.done) ?? hits[0];
    return {
      code: rc.codes.join('/'),
      name: rc.name,
      status: hit ? (hit.done ? 'done' : 'planned') : 'missing',
      semKey: hit?.sem.key,
    };
  });

  const areaRules: AreaRuleStatus[] = (req.areaRules ?? []).map((rule) => {
    let done = 0;
    let planned = 0;
    for (const { c, done: d } of chosen.values()) {
      if (d && isFailed(c.grade)) continue;
      const hit = rule.codes
        ? rule.codes.includes(c.code)
        : c.category === rule.category && !!c.area && rule.areas.includes(c.area);
      if (!hit) continue;
      if (d) done++;
      else planned++;
    }
    return { id: rule.id, name: rule.name, category: rule.codes ? undefined : rule.category, minCount: rule.minCount, done, planned };
  });

  // 영역 조건이 있는 이수구분은 영역별 학점도 계산
  const areaCats = new Set(areaRules.map((r) => r.category).filter(Boolean) as string[]);
  for (const id of areaCats) {
    const cat = byId.get(id);
    if (!cat) continue;
    const by = new Map<string, Amount>();
    for (const { c, done: d } of chosen.values()) {
      if (c.category !== id || (d && isFailed(c.grade)) || fillTarget.has(c.code)) continue;
      const key = c.area || '영역 미지정';
      const a = by.get(key) ?? { done: 0, planned: 0 };
      a[d ? 'done' : 'planned'] += c.credits;
      by.set(key, a);
    }
    cat.areas = [...by.entries()]
      .map(([area, a]) => ({ area, ...a }))
      .sort((a, b) => a.area.localeCompare(b.area, 'ko'));
  }

  // 1년(학년)에 1과목만 신청할 수 있는 이수구분
  for (const id of req.onePerYear ?? []) {
    const cat = byId.get(id);
    if (!cat) continue;
    cat.perYear = [...chosen.values()]
      .filter(({ c, done: d }) => c.category === id && !(d && isFailed(c.grade)))
      .map(({ c, done: d, sem }) => ({ year: sem.year, name: c.name, done: d }))
      .sort((a, b) => a.year - b.year);
  }

  return {
    total: { ...total, min: req.totalCredits },
    categories: cats,
    groups,
    required,
    areaRules,
    retakes,
    uncategorized,
    gpa: computeGpa([...chosen.values()].filter((x) => x.done).map((x) => x.c)),
  };
}
