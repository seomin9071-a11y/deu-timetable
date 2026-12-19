import type { Course, PlannedCourse, Requirement, SemesterPlan } from '../types';
import { SEMESTERS } from '../data';
import { coursesOverlap } from './time';
import { isFailed } from './grades';

export interface CourseCheck {
  /** 이 학기에 이미 같은 분반이 들어 있음 */
  added: boolean;
  /** 같은 과목(교과목번호)이 다른 분반·다른 출처로 이 학기에 있음 */
  otherSection: PlannedCourse | null;
  /** 시간이 겹치는 과목들 */
  conflicts: PlannedCourse[];
  /** 다른 학기에서 이미 담은 경우 그 학기 key 목록 */
  takenIn: string[];
  /** 그중 '이수 완료' 학기에서 이수한 학기 key 목록 (F·NP는 다시 들어야 해서 제외) */
  completedIn: string[];
  /**
   * 과목 수 제한에 걸린 경우: 1년에 1과목(자율교양)을 같은 학년에 이미 담았거나,
   * 학기당 1과목(계열·균형교양)을 이 학기에 이미 담았을 때
   */
  countLimit: { course: PlannedCourse; semKey: string; scope: 'year' | 'semester' } | null;
  /** 아직 들을 수 없는 학년 (예: 자율교양은 2학년부터). 들을 수 있는 학년, 없으면 null */
  tooEarly: number | null;
}

export type CountRules = Pick<Requirement, 'onePerYear' | 'onePerSemester' | 'yearGated'>;

export function checkCourse(
  course: Course,
  semKey: string,
  semesters: Record<string, SemesterPlan>,
  rules: CountRules = {},
): CourseCheck {
  const here = semesters[semKey]?.courses ?? [];
  const added = here.some((c) => c.key === course.key);
  const otherSection = here.find((c) => c.code === course.code && c.key !== course.key) ?? null;
  const conflicts = here.filter((c) => c.key !== course.key && coursesOverlap(c, course));
  const takenIn = SEMESTERS.filter(
    (s) => s.key !== semKey && semesters[s.key]?.courses.some((c) => c.code === course.code),
  ).map((s) => s.key);
  const completedIn = takenIn.filter((k) => {
    const p = semesters[k];
    return p?.status === 'done' && p.courses.some((c) => c.code === course.code && !isFailed(c.grade));
  });
  let countLimit: CourseCheck['countLimit'] = null;
  const perYear = !!rules.onePerYear?.includes(course.category);
  const perSem = !!rules.onePerSemester?.includes(course.category);
  if (perYear || perSem) {
    const year = SEMESTERS.find((s) => s.key === semKey)?.year;
    for (const s of SEMESTERS) {
      if (perYear ? s.year !== year : s.key !== semKey) continue;
      // 같은 과목을 같은 해 다른 학기에 또 담는 것도 1과목을 넘어요
      const hit = semesters[s.key]?.courses.find(
        (c) => c.category === course.category && !(s.key === semKey && c.key === course.key),
      );
      if (hit) {
        countLimit = { course: hit, semKey: s.key, scope: perYear ? 'year' : 'semester' };
        break;
      }
    }
  }
  const semYear = SEMESTERS.find((s) => s.key === semKey)?.year ?? 1;
  const tooEarly =
    rules.yearGated?.includes(course.category) && course.year && course.year > semYear ? course.year : null;
  return { added, otherSection, conflicts, takenIn, completedIn, countLimit, tooEarly };
}

export const semesterCredits = (plan: SemesterPlan | undefined) =>
  (plan?.courses ?? []).reduce((sum, c) => sum + c.credits, 0);

/** 수강신청 학점 제한 기준 학점 (지도교수멘토링 등 제외) */
export const limitCredits = (courses: { code: string; credits: number }[], req: Requirement) => {
  const ex = new Set(req.creditsExcludedFromLimit ?? []);
  return courses.reduce((sum, c) => sum + (ex.has(c.code) ? 0 : c.credits), 0);
};
