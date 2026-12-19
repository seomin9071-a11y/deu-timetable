import type {
  Catalog,
  Course,
  Curriculum,
  CurriculumCourse,
  RawCatalog,
  RawCourse,
  Requirement,
  SemesterDef,
  Term,
} from '../types';
import { parseTimeText } from '../lib/time';

import catalog2026_1 from './catalogs/2026-1.json';
import catalog2026_2 from './catalogs/2026-2.json';
import curriculum2026 from './curriculum/2026.json';
import ai2026 from './requirements/ai-2026.json';

/* ── 이수구분 표시 정보 ─────────────────────────────── */
export const CATEGORY_META: Record<string, { label: string; tone: string }> = {
  COMMON: { label: '공통교양', tone: 'rose' },
  SERIES: { label: '계열교양', tone: 'amber' },
  BALANCE: { label: '균형교양', tone: 'green' },
  AUTO: { label: '자율교양', tone: 'sky' },
  MAJOR_REQ: { label: '전공필수', tone: 'indigo' },
  MAJOR_ELEC: { label: '전공선택', tone: 'teal' },
  FREE: { label: '일반선택', tone: 'gray' },
  MD: { label: '마이크로디그리', tone: 'violet' },
  SECOND: { label: '제2전공', tone: 'violet' },
};
export const CATEGORY_ORDER = Object.keys(CATEGORY_META);
/** 개설강좌·편람에 있는 이수구분 (마이크로디그리·제2전공은 직접 입력이나 이수 형태로만 생김) */
export const CATALOG_CATEGORIES = CATEGORY_ORDER.filter((id) => id !== 'MD' && id !== 'SECOND');
export const categoryLabel = (id: string) => CATEGORY_META[id]?.label ?? id;
export const BALANCE_AREAS = ['1영역', '2영역', '3영역', '4영역', '공통영역'];

/* ── 교육과정 (편람) ────────────────────────────────── */
export const CURRICULUM = curriculum2026 as unknown as Curriculum;
const curriculumByCode = new Map(CURRICULUM.courses.map((c) => [c.code, c]));
export const findCurriculumCourse = (code: string) => curriculumByCode.get(code);

export const curriculumToCourse = (c: CurriculumCourse): Course => ({
  key: `cur-${c.code}`,
  code: c.code,
  name: c.name,
  section: '-',
  credits: c.credits,
  category: c.category,
  area: c.area,
  year: c.year,
  dept: c.dept,
  note: c.note,
  slots: [],
});

/* ── 개설강좌 카탈로그 ──────────────────────────────── */
export function toCourse(r: RawCourse): Course {
  const cur = curriculumByCode.get(r.code);
  const section = r.section ?? '001';
  return {
    key: `${r.code}-${section}`,
    code: r.code,
    name: r.name,
    section,
    credits: r.credits ?? cur?.credits ?? 3,
    category: r.category ?? cur?.category ?? 'FREE',
    area: r.area ?? cur?.area,
    year: r.year ?? cur?.year,
    professor: r.professor,
    dept: r.dept,
    online: r.online,
    slots: parseTimeText(r.time),
  };
}

/** DAP 수업계획서 팝업 주소 (수업계획서조회 화면의 '조회' 버튼과 같은 주소) */
const syllabusUrl = (cat: RawCatalog, r: RawCourse) =>
  r.emp == null || typeof cat.term !== 'number'
    ? undefined
    : `https://dap.deu.ac.kr/Student/UCB/Ucb0510qPopup01.aspx?year=${cat.year}&smt=${cat.term * 10}` +
      `&curi_num=${r.code}&course_cls=${r.section ?? '001'}&emp_id=${r.emp}&grad_div=${r.grad ?? '01'}&print_div=N`;

const loadCatalog = (raw: unknown): Catalog => {
  const c = raw as RawCatalog;
  return { ...c, courses: c.courses.map((r) => ({ ...toCourse(r), syllabus: syllabusUrl(c, r) })) };
};

export const CATALOGS: Catalog[] = [catalog2026_1, catalog2026_2].map(loadCatalog);
export const findCatalog = (id: string | null | undefined) => CATALOGS.find((c) => c.id === id) ?? null;

const catalogCourseIndex = new Map(CATALOGS.flatMap((cat) => cat.courses.map((c) => [`${cat.id}:${c.key}`, c] as const)));
/**
 * 과목의 수업계획서 주소. 예전에 담아 둔 과목엔 주소가 없어서 개설강좌에서 같은 분반을 찾아요.
 * 개설강좌에서 담은 과목만 (직접 입력·교육과정 과목은 분반이 없어서 없음).
 */
export function syllabusFor(c: Course & { catalogId?: string; source?: string }): string | undefined {
  if (c.syllabus) return c.syllabus;
  if (c.source && c.source !== 'catalog') return undefined;
  if (c.catalogId) return catalogCourseIndex.get(`${c.catalogId}:${c.key}`)?.syllabus;
  for (const cat of [...CATALOGS].reverse()) {
    const hit = catalogCourseIndex.get(`${cat.id}:${c.key}`);
    if (hit?.syllabus) return hit.syllabus;
  }
  return undefined;
}

/* ── 졸업요건 ───────────────────────────────────────── */
export const REQUIREMENTS: Requirement[] = [ai2026] as unknown as Requirement[];
export const findRequirement = (id: string) => REQUIREMENTS.find((r) => r.id === id) ?? REQUIREMENTS[0];

/**
 * 이수 형태를 반영한 졸업요건.
 * 주전공 전필/전선 최소 학점을 바꾸고, 마이크로디그리·제2전공 영역을 넣고,
 * 일반선택 자리는 총 학점에서 나머지를 뺀 만큼으로 다시 계산해요.
 */
export function applyTrack(req: Requirement, trackId: string, useAx: boolean): Requirement {
  const track = req.tracks?.find((t) => t.id === trackId);
  if (!track || track.id === req.tracks?.[0]?.id) return req;
  const major = track.majorReq + track.majorElec;
  const ge = req.groups?.find((g) => g.id === 'GE_ALL')?.min ?? 0;
  const extraMin = track.extra?.min ?? 0;
  const ax = useAx && track.axEligible ? req.axMicrodegree : undefined;

  const categories = req.categories.flatMap((c) => {
    if (c.id === 'MAJOR_REQ') return [{ ...c, min: track.majorReq }];
    if (c.id === 'MAJOR_ELEC') return [{ ...c, min: track.majorElec }];
    if (c.absorbsSurplusOf) {
      const free = { ...c, min: Math.max(0, req.totalCredits - ge - major - extraMin) };
      return track.extra ? [{ ...track.extra, fillCodes: ax?.codes }, free] : [free];
    }
    return [c];
  });
  const groups = req.groups?.map((g) => (g.id === 'MAJOR_ALL' ? { ...g, min: major } : g));
  const areaRules = ax
    ? [
        ...(req.areaRules ?? []),
        {
          id: 'AX',
          name: `${ax.name} ${ax.count}과목 (${ax.codes.length}과목 중)`,
          category: '',
          areas: [],
          codes: ax.codes,
          minCount: ax.count,
        },
      ]
    : req.areaRules;
  return { ...req, categories, groups, areaRules };
}

/* ── 학기 목록 (정규 8학기 + 계절학기) ─────────────── */
export const SEMESTERS: SemesterDef[] = [1, 2, 3, 4].flatMap((y) => [
  { key: `${y}-1`, label: `${y}학년 1학기`, short: '1학기', year: y, term: 1 as Term, seasonal: false },
  { key: `${y}-S`, label: `${y}학년 여름학기`, short: '여름', year: y, term: 'S' as Term, seasonal: true },
  { key: `${y}-2`, label: `${y}학년 2학기`, short: '2학기', year: y, term: 2 as Term, seasonal: false },
  { key: `${y}-W`, label: `${y}학년 겨울학기`, short: '겨울', year: y, term: 'W' as Term, seasonal: true },
]);
export const findSemester = (key: string) => SEMESTERS.find((s) => s.key === key) ?? SEMESTERS[0];

/** 학년·학기 → 실제 연도 (입학년도 기준, 휴학 없음 가정) */
export const calendarYear = (sem: SemesterDef, admissionYear: number) => admissionYear + sem.year - 1;
export const termLabel = (sem: SemesterDef, admissionYear: number) =>
  `${calendarYear(sem, admissionYear)}-${sem.term === 'S' ? '여름' : sem.term === 'W' ? '겨울' : sem.term}`;

/** 그 학기 개설강좌가 있으면 그것, 없으면 같은 학기의 가장 최근 자료(예상) */
export function autoCatalogFor(sem: SemesterDef, admissionYear: number): Catalog | null {
  const year = calendarYear(sem, admissionYear);
  const same = CATALOGS.filter((c) => c.term === sem.term).sort((a, b) => b.year - a.year);
  return same.find((c) => c.year === year) ?? same.find((c) => c.year < year) ?? same[0] ?? null;
}

export function resolveCatalog(sem: SemesterDef, catalogId: string | null | undefined, admissionYear: number) {
  return catalogId === undefined ? autoCatalogFor(sem, admissionYear) : findCatalog(catalogId);
}
