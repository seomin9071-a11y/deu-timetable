import type { Course, SemesterPlan } from '../types';
import { SEMESTERS, findCurriculumCourse, findSemester } from '../data';
import aiPrereq from '../data/prereq/ai-2026.json';

interface PrereqRule {
  code: string;
  name: string;
  after: { codes: string[]; name: string }[];
}
interface PrereqFile {
  requirementId: string;
  note: string;
  rules: PrereqRule[];
}

const FILES = [aiPrereq as PrereqFile];
export const prereqNote = (requirementId: string) => FILES.find((f) => f.requirementId === requirementId)?.note;

export interface CourseAdvice {
  /** 아직 앞 학기에 담지 않은 '먼저 들으면 좋은 과목' */
  missing: string[];
  /** 편람 권장 학년보다 이르게 담으면 그 권장 학기 (예: "3학년 1학기") */
  early?: string;
}

/**
 * semKey 학기에 course를 듣는다고 할 때의 안내.
 * 선수 추천은 그 학기보다 앞선 학기(계절학기 포함)에 담긴 과목만 이수한 것으로 봐요.
 */
export function adviseCourse(
  course: Course,
  semKey: string,
  semesters: Record<string, SemesterPlan>,
  requirementId: string,
): CourseAdvice {
  const order = SEMESTERS.findIndex((s) => s.key === semKey);
  const before = new Set(
    SEMESTERS.slice(0, Math.max(order, 0)).flatMap((s) => (semesters[s.key]?.courses ?? []).map((c) => c.code)),
  );
  const rule = FILES.find((f) => f.requirementId === requirementId)?.rules.find((r) => r.code === course.code);
  const missing = (rule?.after ?? []).filter((g) => !g.codes.some((c) => before.has(c))).map((g) => g.name);

  // 권장 학년: 전공 과목만 (교양의 year는 '수강 가능 학년'이라 경고하지 않음)
  let early: string | undefined;
  const cur = findCurriculumCourse(course.code);
  const sem = findSemester(semKey);
  if (cur?.year && course.category.startsWith('MAJOR') && sem.year < cur.year) {
    early = `${cur.year}학년${cur.term ? ` ${cur.term}학기` : ''}`;
  }
  return { missing, early };
}
