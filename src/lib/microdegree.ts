import md2026 from '../data/microdegrees/2026.json';
import type { Catalog, Course, PlannedCourse, SemesterPlan } from '../types';
import { SEMESTERS, findCurriculumCourse } from '../data';
import { isFailed } from './grades';

export interface MdCourse {
  name: string;
  /** 편성 학년 (PDF의 괄호 숫자) */
  year: number;
  /** AX처럼 교과목번호로 맞추는 과정 */
  code?: string;
}
export interface MdGroup {
  /** 개설 학과 (또는 균형교양·자율교양 같은 묶음). 단일 학과 과정은 null */
  label: string | null;
  courses: MdCourse[];
}
export interface Microdegree {
  id: string;
  name: string;
  /** 주관(참여) 학과 */
  depts: string[];
  note?: string;
  groups: MdGroup[];
  /** 신청 가능 여부가 자료에 없는 과정 (AX) */
  unconfirmed?: boolean;
}

export const MD_SOURCE = md2026.source;
export const MICRODEGREES = md2026.programs as Microdegree[];
/** 이수기준 학점 (단일형·연계형 모두 12학점) */
export const MD_CREDITS = 12;
/** 교양 과목으로 짠 과정을 운영하는 곳 */
export const GE_HOST = '동의지천융합대학';

/** 과목명 비교용: 띄어쓰기·괄호 무시 */
export const normName = (s: string) => s.replace(/[\s()（）]/g, '');

export type MdKind = 'single' | 'linked';
export const mdKind = (m: Microdegree): MdKind => (m.depts.length === 1 ? 'single' : 'linked');

export interface Eligibility {
  ok: boolean;
  /** 화면에 보여 줄 한 줄 */
  text: string;
  /** 이수 판정에 쓰는 조건 */
  minOther?: number;
  minPerGroup?: number;
}

/**
 * 「마이크로디그리 과정의 신청 및 이수방법」 기준
 * - 단일형: 주관 학과 학생은 신청 불가
 * - 연계형: 누구나 신청. 참여 학과 학생은 다른 학과 학점을 전체의 50% 이상
 * - 3개 학과 이상 연계: 학과별 과목을 최소 3학점 이상
 */
export function eligibility(m: Microdegree, homeDept: string): Eligibility {
  if (m.unconfirmed) return { ok: true, text: '전부 우리 학과 과목이라 신청할 수 있는지 학사지원팀에 확인이 필요해요' };
  const member = m.depts.includes(homeDept);
  const many = m.depts.length >= 3;
  if (mdKind(m) === 'single') {
    if (member) return { ok: false, text: '우리 학과가 연 단일형이라 신청할 수 없어요' };
    return { ok: true, text: m.depts[0] === GE_HOST ? '누구나 신청 · 교양 과목으로 채워요' : '다른 학과 단일형 · 신청할 수 있어요' };
  }
  if (member)
    return {
      ok: true,
      text: `우리 학과가 참여한 연계형 · 다른 학과 과목을 ${MD_CREDITS / 2}학점 이상 들어야 인정돼요${many ? ' (학과별 3학점 이상)' : ''}`,
      minOther: MD_CREDITS / 2,
      minPerGroup: many ? 3 : undefined,
    };
  return {
    ok: true,
    text: `연계형 · 신청할 수 있어요${many ? ' (학과별 과목을 3학점 이상씩)' : ''}`,
    minPerGroup: many ? 3 : undefined,
  };
}

export interface CourseHit {
  semKey: string;
  semLabel: string;
  done: boolean;
  credits: number;
}

export interface MdProgress {
  /** MD 과목 → 내가 담은/들은 기록 (과목명 또는 교과목번호로 맞춤) */
  hits: Map<MdCourse, CourseHit>;
  done: number;
  planned: number;
  /** 그룹(학과)별 학점 */
  byGroup: number[];
  /** 조건까지 따져서 다 채웠는지 (계획 포함) */
  met: boolean;
  /** 아직 못 채운 조건 */
  missing: string[];
}

const FREE_MAJOR = '소프트웨어융합대학(자유전공)';
/**
 * 이 묶음 과목으로 쳐도 되는 과목인지 (과목명이 같아도 다른 학과 과목은 따로예요)
 * - 교양 과정·교양 묶음: 교양 과목
 * - 우리 학과 묶음: 우리 학과 과목 (자유전공 1학년 전공 포함)
 * - 다른 학과 묶음: 그 학과 과목, 또는 직접 입력한 과목
 */
function deptOk(c: { dept?: string; source?: string }, m: Microdegree, g: MdGroup, homeDept: string): boolean {
  const gd = g.label ?? m.depts[0];
  if (m.depts.includes(GE_HOST) || /교양$/.test(gd)) return c.dept === '교양' || c.source === 'manual';
  if (gd === homeDept) return c.dept === homeDept || c.dept === FREE_MAJOR || c.source === 'manual';
  return c.source === 'manual' || (!!c.dept && (c.dept === gd || c.dept.startsWith(gd)));
}

/** F·NP가 아닌, 담았거나 들은 과목 */
function chosenCourses(semesters: Record<string, SemesterPlan>) {
  const out: { c: PlannedCourse; semKey: string; done: boolean }[] = [];
  for (const s of SEMESTERS) {
    const p = semesters[s.key];
    if (!p) continue;
    for (const c of p.courses) if (!isFailed(c.grade)) out.push({ c, semKey: s.key, done: p.status === 'done' });
  }
  return out;
}

export function mdProgress(m: Microdegree, semesters: Record<string, SemesterPlan>, homeDept: string): MdProgress {
  const chosen = chosenCourses(semesters);
  const hits = new Map<MdCourse, CourseHit>();
  const used = new Set<PlannedCourse>();
  let done = 0;
  let planned = 0;
  const byGroup = m.groups.map(() => 0);
  m.groups.forEach((g, gi) => {
    for (const mc of g.courses) {
      const key = normName(mc.name);
      const hit = chosen.find(
        (x) => !used.has(x.c) && (mc.code ? x.c.code === mc.code : normName(x.c.name) === key && deptOk(x.c, m, g, homeDept)),
      );
      if (!hit) continue;
      used.add(hit.c);
      const sem = SEMESTERS.find((s) => s.key === hit.semKey)!;
      hits.set(mc, { semKey: hit.semKey, semLabel: sem.label, done: hit.done, credits: hit.c.credits });
      if (hit.done) done += hit.c.credits;
      else planned += hit.c.credits;
      byGroup[gi] += hit.c.credits;
    }
  });
  const el = eligibility(m, homeDept);
  const missing: string[] = [];
  const sum = done + planned;
  if (sum < MD_CREDITS) missing.push(`${MD_CREDITS - sum}학점 더`);
  if (el.minOther) {
    const other = m.groups.reduce((s, g, i) => (g.label === homeDept ? s : s + byGroup[i]), 0);
    if (other < el.minOther) missing.push(`다른 학과 과목 ${el.minOther - other}학점 더`);
  }
  if (el.minPerGroup) {
    m.groups.forEach((g, i) => {
      if (byGroup[i] < el.minPerGroup!) missing.push(`${g.label ?? '이 과정'} 과목 ${el.minPerGroup! - byGroup[i]}학점 더`);
    });
  }
  return { hits, done, planned, byGroup, met: el.ok && missing.length === 0, missing };
}

/** 이 학기 개설강좌에서 MD 과목의 분반 찾기 */
export function sectionsIn(catalog: Catalog | null, mc: MdCourse, m: Microdegree, g: MdGroup, homeDept: string): Course[] {
  if (!catalog) return [];
  const key = normName(mc.name);
  return catalog.courses.filter((c) => (mc.code ? c.code === mc.code : normName(c.name) === key && deptOk(c, m, g, homeDept)));
}

/** 졸업요건의 AX 마이크로디그리를 목록용 과정으로 */
export function axProgram(ax: { name: string; codes: string[] } | undefined, homeDept: string): Microdegree | null {
  if (!ax) return null;
  return {
    id: 'ax',
    name: `${ax.name} (${homeDept})`,
    depts: [homeDept],
    note: '2026 신설 · 6과목 중 4과목',
    unconfirmed: true,
    groups: [
      {
        label: homeDept,
        courses: ax.codes.map((code) => {
          const cur = findCurriculumCourse(code);
          return { name: cur?.name ?? code, year: cur?.year ?? 1, code };
        }),
      },
    ],
  };
}

/** 컴퓨터·SW 계열 과정 (인공지능학과 학생이 관심 있을 만한) */
export const isSwRelated = (m: Microdegree) =>
  m.depts.some((d) => /컴퓨터|소프트웨어|인공지능|전자공학|빅데이터|게임공학/.test(d));
export const isGeBased = (m: Microdegree) => m.depts.includes(GE_HOST);
