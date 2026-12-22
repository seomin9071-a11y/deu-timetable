/** 0=월 … 5=토 */
export type Day = 0 | 1 | 2 | 3 | 4 | 5;

/** 수업 한 칸. start/end는 자정부터의 분(min) 단위 */
export interface TimeSlot {
  day: Day;
  start: number;
  end: number;
  /** 교시 기반일 때 시작·끝 교시 */
  p1?: number;
  p2?: number;
  room?: string;
}

export type Term = 1 | 2 | 'S' | 'W';

/** 개설강좌 데이터 파일(JSON)의 과목 형식. 학사정보시스템 표를 그대로 옮기면 됩니다. */
export interface RawCourse {
  code: string; // 교과목번호
  section?: string; // 분반
  name: string;
  professor?: string;
  dept?: string; // 개설 학과
  /** 포털 형식 "산학협력관-811[화 8], 지천관-620[수 1-2]" 또는 "월 09:00-10:15" */
  time?: string;
  online?: boolean;
  /** DAP 수업계획서 주소에 쓰는 담당교원 번호 (emp_id) */
  emp?: string;
  /** DAP 수업계획서 주소의 grad_div (없으면 "01") */
  grad?: string;
  /** 아래 항목은 비워 두면 교육과정 데이터에서 교과목번호로 채움 */
  credits?: number;
  category?: string;
  area?: string;
  year?: number;
}

export interface RawCatalog {
  id: string;
  label: string;
  year: number;
  term: Term;
  source?: string;
  note?: string;
  courses: RawCourse[];
}

export interface Course {
  key: string;
  code: string;
  name: string;
  section: string;
  credits: number;
  category: string;
  area?: string;
  professor?: string;
  year?: number;
  dept?: string;
  online?: boolean;
  note?: string;
  slots: TimeSlot[];
  /** DAP 수업계획서 주소 (DAP에 로그인돼 있어야 열려요) */
  syllabus?: string;
}

export interface Catalog extends Omit<RawCatalog, 'courses'> {
  courses: Course[];
}

/** 교육과정(편람) 과목 — 시간 정보 없음 */
export interface CurriculumCourse {
  code: string;
  name: string;
  credits: number;
  category: string;
  year?: number;
  term?: 1 | 2 | null; // null = 1·2학기 모두
  /** 두 학기 모두 열리지만 우리 단과대학(소프트웨어융합대학)이 듣는 학기 (예: 기본영어는 1학기) */
  homeTerm?: 1 | 2;
  area?: string;
  dept?: string;
  note?: string;
}

export interface Curriculum {
  id: string;
  label: string;
  source?: string;
  courses: CurriculumCourse[];
}

export interface PlannedCourse extends Course {
  source: 'catalog' | 'curriculum' | 'manual';
  catalogId?: string;
  /** 받은 성적 등급 (A+, A0 … F, P, NP) */
  grade?: string;
}

export type SemesterStatus = 'planned' | 'done';

export interface PlanVariant {
  id: string;
  name: string;
  /** 비활성 안의 과목. 활성 안의 과목은 SemesterPlan.courses가 원본이에요. */
  courses: PlannedCourse[];
}

export interface SemesterPlan {
  /** 지금 선택된 안(A안 등)의 과목: 졸업요건·겹침 계산은 이것만 봐요 */
  courses: PlannedCourse[];
  status: SemesterStatus;
  /** undefined = 자동(학기에 맞는 개설강좌), null = 없음 */
  catalogId?: string | null;
  /** 시간표 안 목록. 없으면 'A안' 하나만 있는 것으로 취급 */
  variants?: PlanVariant[];
  activeVariant?: string;
}

export interface SemesterDef {
  key: string; // "2-1", "2-S" …
  label: string; // "2학년 1학기"
  short: string; // "1학기"
  year: number;
  term: Term;
  seasonal: boolean;
}

export interface RequirementCategory {
  id: string;
  name: string;
  min: number;
  /** 최소 학점을 넘긴 초과분을 다른 영역으로 인정 (예: 전공필수 초과 → 전공선택) */
  overflowTo?: string;
  /** 이 그룹들의 최소 학점 초과분도 이 영역 학점으로 채움 (예: 일반선택 ← 교양·전공 초과분) */
  absorbsSurplusOf?: string[];
  /** 영역 설명 (졸업요건 패널에서 펼쳐 보기) */
  description?: string[];
  /** 이 교과목번호 과목은 이 영역을 먼저 채움 (예: AX 마이크로디그리 과목) */
  fillCodes?: string[];
}

/** 이수 형태 (단일전공 / 마이크로디그리 / 제2전공): 주전공 요구학점이 바뀜 */
export interface Track {
  id: string;
  name: string;
  majorReq: number;
  majorElec: number;
  /** 마이크로디그리·제2전공 영역 */
  extra?: { id: string; name: string; min: number };
  /** AX 마이크로디그리 과목으로 채울 수 있는지 */
  axEligible?: boolean;
}

export interface AxMicrodegree {
  name: string;
  codes: string[];
  count: number;
  credits: number;
}

export interface RequirementGroup {
  id: string;
  name: string;
  categories: string[];
  min: number;
}

export interface AreaRule {
  id: string;
  name: string;
  category: string;
  areas: string[];
  minCount: number;
  /** 영역 대신 교과목번호로 세는 조건 (이수구분 무관) */
  codes?: string[];
}

export interface Requirement {
  id: string;
  name: string;
  /** 학생 소속 학과 (마이크로디그리 신청 조건 판단) */
  dept?: string;
  source?: string;
  totalCredits: number;
  maxCreditsPerSemester: number;
  minCreditsPerSemester?: number;
  maxCreditsSeasonal: number;
  /** 학기 학점 제한 계산에서 빼는 과목 (예: 지도교수멘토링) */
  creditsExcludedFromLimit?: string[];
  categories: RequirementCategory[];
  groups?: RequirementGroup[];
  areaRules?: AreaRule[];
  requiredCourses?: { codes: string[]; name: string }[];
  tracks?: Track[];
  axMicrodegree?: AxMicrodegree;
  /** 직전 정규학기 평점에 따른 최대 신청학점 (minGpa 높은 순으로 첫 번째로 맞는 것) */
  creditLimitByGpa?: { minGpa: number; max: number; /** 직전 학기 최소 이수학점 */ minCredits?: number }[];
  /** 1년(학년)에 1과목만 신청할 수 있는 이수구분 (예: 자율교양) */
  onePerYear?: string[];
  /** 한 학기에 1과목만 신청할 수 있는 이수구분 (예: 계열교양, 균형교양) */
  onePerSemester?: string[];
  /** 과목의 학년보다 이른 학기에는 담을 수 없는 이수구분 (예: 자율교양은 대부분 2학년부터) */
  yearGated?: string[];
}
