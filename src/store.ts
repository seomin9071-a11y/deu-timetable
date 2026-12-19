import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlanVariant, PlannedCourse, SemesterPlan, SemesterStatus } from './types';
import { REQUIREMENTS, findSemester } from './data';

export const STORAGE_KEY = 'deu-planner-v2';
export const EXPORT_APP_ID = 'deu-timetable';

const EMPTY_PLAN: SemesterPlan = { courses: [], status: 'planned' };
export const getSemester = (semesters: Record<string, SemesterPlan>, key: string): SemesterPlan =>
  semesters[key] ?? EMPTY_PLAN;

/** 학기의 시간표 안 목록 (활성 안의 과목은 현재 courses로 채워서 돌려줌) */
export function variantsOf(p: SemesterPlan): PlanVariant[] {
  const list = p.variants?.length ? p.variants : [{ id: 'A', name: 'A안', courses: [] }];
  const active = activeVariantId(p);
  return list.map((v) => (v.id === active ? { ...v, courses: p.courses } : v));
}
export const activeVariantId = (p: SemesterPlan) => p.activeVariant ?? p.variants?.[0]?.id ?? 'A';

const nextVariantName = (list: PlanVariant[]) => {
  for (const ch of 'ABCDEFGHIJ') if (!list.some((v) => v.name === `${ch}안`)) return { id: ch + Date.now().toString(36), name: `${ch}안` };
  return { id: 'V' + Date.now().toString(36), name: `${list.length + 1}안` };
};

export interface PersistedData {
  requirementId: string;
  /** 이수 형태 (단일전공·마이크로디그리·제2전공) */
  track: string;
  /** 마이크로디그리를 AX 마이크로디그리 과목으로 채우기 */
  useAx: boolean;
  admissionYear: number;
  showSeasonal: boolean;
  activeSemester: string;
  semesters: Record<string, SemesterPlan>;
}

interface PlannerState extends PersistedData {
  setRequirement: (id: string) => void;
  setTrack: (id: string) => void;
  setUseAx: (v: boolean) => void;
  setAdmissionYear: (y: number) => void;
  setActive: (key: string) => void;
  setShowSeasonal: (v: boolean) => void;
  addCourse: (semKey: string, course: PlannedCourse) => void;
  removeCourse: (semKey: string, courseKey: string) => void;
  setGrade: (semKey: string, courseKey: string, grade: string | undefined) => void;
  setStatus: (semKey: string, status: SemesterStatus) => void;
  setCatalog: (semKey: string, catalogId: string | null | undefined) => void;
  clearSemester: (semKey: string) => void;
  /** 새 안 추가 (copy=true면 지금 안을 복제) 후 그 안으로 전환 */
  addVariant: (semKey: string, copy: boolean) => void;
  switchVariant: (semKey: string, variantId: string) => void;
  renameVariant: (semKey: string, variantId: string, name: string) => void;
  deleteVariant: (semKey: string, variantId: string) => void;
  importData: (data: Partial<PersistedData>) => void;
  resetAll: () => void;
}

const initial: PersistedData = {
  requirementId: REQUIREMENTS[0].id,
  track: 'single',
  useAx: true,
  admissionYear: 2026,
  showSeasonal: false,
  activeSemester: '1-1',
  semesters: {},
};

export const useStore = create<PlannerState>()(
  persist(
    (set) => {
      const patchSem = (semKey: string, fn: (p: SemesterPlan) => SemesterPlan) =>
        set((s) => ({ semesters: { ...s.semesters, [semKey]: fn(getSemester(s.semesters, semKey)) } }));

      return {
        ...initial,
        setRequirement: (id) => set({ requirementId: id }),
        setTrack: (id) => set({ track: id }),
        setUseAx: (v) => set({ useAx: v }),
        setAdmissionYear: (y) => set({ admissionYear: y }),
        setActive: (key) => set({ activeSemester: key }),
        setShowSeasonal: (v) =>
          set((s) => {
            const active = findSemester(s.activeSemester);
            return {
              showSeasonal: v,
              activeSemester: !v && active.seasonal ? `${active.year}-${active.term === 'S' ? 1 : 2}` : s.activeSemester,
            };
          }),
        addCourse: (semKey, course) => patchSem(semKey, (p) => ({ ...p, courses: [...p.courses, course] })),
        removeCourse: (semKey, courseKey) =>
          patchSem(semKey, (p) => ({ ...p, courses: p.courses.filter((c) => c.key !== courseKey) })),
        setGrade: (semKey, courseKey, grade) =>
          patchSem(semKey, (p) => ({
            ...p,
            courses: p.courses.map((c) => (c.key === courseKey ? { ...c, grade: grade || undefined } : c)),
          })),
        setStatus: (semKey, status) => patchSem(semKey, (p) => ({ ...p, status })),
        setCatalog: (semKey, catalogId) => patchSem(semKey, (p) => ({ ...p, catalogId })),
        clearSemester: (semKey) => patchSem(semKey, (p) => ({ ...p, courses: [] })),
        addVariant: (semKey, copy) =>
          patchSem(semKey, (p) => {
            const list = variantsOf(p);
            const v = nextVariantName(list);
            return {
              ...p,
              variants: [...list, { ...v, courses: [] }],
              activeVariant: v.id,
              courses: copy ? p.courses.map((c) => ({ ...c })) : [],
            };
          }),
        switchVariant: (semKey, variantId) =>
          patchSem(semKey, (p) => {
            const list = variantsOf(p); // 현재 안의 과목을 저장해 둔 목록
            const target = list.find((v) => v.id === variantId);
            if (!target || variantId === activeVariantId(p)) return p;
            return { ...p, variants: list, activeVariant: variantId, courses: target.courses };
          }),
        renameVariant: (semKey, variantId, name) =>
          patchSem(semKey, (p) => ({
            ...p,
            variants: variantsOf(p).map((v) => (v.id === variantId ? { ...v, name: name.trim() || v.name } : v)),
            activeVariant: activeVariantId(p),
          })),
        deleteVariant: (semKey, variantId) =>
          patchSem(semKey, (p) => {
            const list = variantsOf(p);
            if (list.length <= 1) return p;
            const rest = list.filter((v) => v.id !== variantId);
            const wasActive = variantId === activeVariantId(p);
            const active = wasActive ? rest[0] : rest.find((v) => v.id === activeVariantId(p))!;
            return { ...p, variants: rest, activeVariant: active.id, courses: active.courses };
          }),
        importData: (data) => set({ ...initial, ...data }),
        resetAll: () => set({ ...initial }),
      };
    },
    {
      name: STORAGE_KEY,
      version: 2,
      // 버전을 올려도 저장된 시간표가 지워지지 않게 (필요하면 여기서 옛 형식을 바꿔요)
      migrate: (persisted) => persisted as PersistedData,
      partialize: (s): PersistedData => ({
        requirementId: s.requirementId,
        track: s.track,
        useAx: s.useAx,
        admissionYear: s.admissionYear,
        showSeasonal: s.showSeasonal,
        activeSemester: s.activeSemester,
        semesters: s.semesters,
      }),
    },
  ),
);
