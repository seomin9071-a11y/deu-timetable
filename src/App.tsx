import { useCallback, useMemo, useRef, useState } from 'react';
import type { Course, PlannedCourse } from './types';
import { CATALOGS, CATEGORY_META, SEMESTERS, applyTrack, calendarYear, findRequirement, findSemester, resolveCatalog, termLabel } from './data';
import { activeVariantId, getSemester, useStore, variantsOf } from './store';
import { exportTimetableImage } from './lib/exportImage';
import { checkCourse, limitCredits } from './lib/check';
import { computeProgress } from './lib/progress';
import { creditLimitFor } from './lib/grades';
import { fmtCredits } from './lib/time';
import { Header } from './components/Header';
import { SemesterTabs } from './components/SemesterTabs';
import { CoursePanel } from './components/CoursePanel';
import { Timetable } from './components/Timetable';
import { SemesterCourseList } from './components/SemesterCourseList';
import { RequirementPanel } from './components/RequirementPanel';
import { ManualCourseDialog } from './components/ManualCourseDialog';
import { VariantTabs } from './components/VariantTabs';
import { MobileNav } from './components/MobileNav';
import { RecommendDialog } from './components/RecommendDialog';
import { CourseDetailDialog } from './components/CourseDetailDialog';
import { MicrodegreeDialog } from './components/MicrodegreeDialog';

type Toast = { msg: string; kind: 'info' | 'error'; id: number };

export default function App() {
  const allSemesters = useStore((s) => s.semesters);
  const showSeasonal = useStore((s) => s.showSeasonal);
  // 계절학기 표시를 끄면 그 학기 과목은 학점 계산·담기 검사에서 빠져요 (데이터는 그대로 남아요)
  const semesters = useMemo(() => {
    if (showSeasonal) return allSemesters;
    const seasonal = new Set(SEMESTERS.filter((s) => s.seasonal).map((s) => s.key));
    return Object.fromEntries(Object.entries(allSemesters).filter(([k]) => !seasonal.has(k)));
  }, [allSemesters, showSeasonal]);
  const activeKey = useStore((s) => s.activeSemester);
  const requirementId = useStore((s) => s.requirementId);
  const admissionYear = useStore((s) => s.admissionYear);
  const addCourse = useStore((s) => s.addCourse);
  const removeCourse = useStore((s) => s.removeCourse);
  const setStatus = useStore((s) => s.setStatus);
  const setCatalog = useStore((s) => s.setCatalog);
  const clearSemester = useStore((s) => s.clearSemester);
  const setGrade = useStore((s) => s.setGrade);
  const addVariant = useStore((s) => s.addVariant);

  const sem = findSemester(activeKey);
  const plan = getSemester(semesters, sem.key);
  const catalog = resolveCatalog(sem, plan.catalogId, admissionYear);
  const catalogEstimated = !!catalog && catalog.year !== calendarYear(sem, admissionYear);
  const track = useStore((s) => s.track);
  const useAx = useStore((s) => s.useAx);
  const req = useMemo(() => applyTrack(findRequirement(requirementId), track, useAx), [requirementId, track, useAx]);
  const creditLimit = creditLimitFor(sem, semesters, req);
  const maxCredits = creditLimit.max;
  /** 직전 학기 성적이 아직 없을 때 성적에 따라 신청할 수 있는 최대 학점 (없으면 maxCredits) */
  const hardMax = creditLimit.potential ?? maxCredits;
  const minCredits = sem.seasonal ? 0 : (req.minCreditsPerSemester ?? 0);
  const progress = useMemo(() => computeProgress(req, semesters), [req, semesters]);

  const [preview, setPreview] = useState<Course | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [recOpen, setRecOpen] = useState(false);
  const [mdOpen, setMdOpen] = useState(false);
  /** 시간표에서 눌러서 정보를 보고 있는 과목 */
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const detail = plan.courses.find((c) => c.key === detailKey);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number>(undefined);

  const notify = useCallback((msg: string, kind: 'info' | 'error' = 'info') => {
    window.clearTimeout(toastTimer.current);
    setToast({ msg, kind, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const RETAKE_BLOCKED = new Set(['A+', 'A0', 'B+', 'B0']);
  const tryAdd = (course: Course, source: PlannedCourse['source']): boolean => {
    setPreview(null);
    const chk = checkCourse(course, sem.key, semesters, req);
    if (chk.tooEarly) {
      notify(`${course.name}은(는) ${chk.tooEarly}학년부터 들을 수 있어요.`, 'error');
      return false;
    }
    if (chk.countLimit) {
      const { course: hit, semKey, scope } = chk.countLimit;
      const catName = CATEGORY_META[course.category]?.label ?? '이 이수구분';
      notify(
        scope === 'year'
          ? `${catName}은 1년에 1과목만 들을 수 있어요. ${findSemester(semKey).label}에 ${hit.name}을(를) 담았어요.`
          : `${catName}은 한 학기에 1과목만 들을 수 있어요. 이 학기에 ${hit.name}을(를) 담았어요.`,
        'error',
      );
      return false;
    }
    if (chk.added) {
      notify('이미 담은 과목이에요.', 'error');
      return false;
    }
    if (chk.otherSection) {
      notify(`${course.name}은(는) 이 학기에 이미 담겨 있어요. 먼저 빼 주세요.`, 'error');
      return false;
    }
    if (chk.conflicts.length) {
      notify(`시간이 겹쳐요: ${chk.conflicts.map((c) => c.name).join(', ')}`, 'error');
      return false;
    }
    // 재수강은 C+ 이하 과목만 (2026-2 수강신청편람). 성적을 넣은 경우에만 막아요.
    // 앞 학기에 이수한 경우만 재수강이에요
    const semIdx = SEMESTERS.findIndex((s) => s.key === sem.key);
    const retakeOf = chk.completedIn.filter((k) => SEMESTERS.findIndex((s) => s.key === k) < semIdx);
    const highGrade = retakeOf
      .map((k) => ({ k, g: semesters[k]?.courses.find((c) => c.code === course.code)?.grade }))
      .find(({ g }) => g && RETAKE_BLOCKED.has(g));
    if (highGrade) {
      notify(
        `재수강은 C+ 이하 과목만 할 수 있어요. ${findSemester(highGrade.k).label}에 ${highGrade.g}을(를) 받았어요.`,
        'error',
      );
      return false;
    }
    addCourse(sem.key, { ...course, source, catalogId: source === 'catalog' ? catalog?.id : undefined });
    setPreview(null);
    const newLimit = limitCredits([...plan.courses, course], req);
    if (newLimit > hardMax)
      notify(`${course.name} 추가 — 신청 기준 ${fmtCredits(newLimit)}학점으로 최대 ${hardMax}학점을 넘어요.`, 'error');
    else if (newLimit > maxCredits)
      notify(`${course.name} 추가 — 신청 기준 ${fmtCredits(newLimit)}학점이에요. 직전 학기 평점이 4.3 이상이어야 ${hardMax}학점까지 신청할 수 있어요.`);
    else if (retakeOf.length)
      notify(`${course.name} 재수강으로 담았어요. 학점은 한 번만 계산되고, 재수강은 학기당 6학점까지예요.`);
    else if (chk.takenIn.length)
      notify(`${course.name} 추가 — ${chk.takenIn.map((k) => findSemester(k).label).join(', ')}에도 있어요. 학점은 한 번만 계산돼요.`);
    else notify(`${course.name} 추가 (${fmtCredits(course.credits)}학점)`);
    return true;
  };

  const handleRemove = (key: string) => {
    const c = plan.courses.find((x) => x.key === key);
    removeCourse(sem.key, key);
    if (c) notify(`${c.name} 뺐어요.`);
  };

  const previewConflict = preview ? checkCourse(preview, sem.key, semesters).conflicts.length > 0 : false;

  return (
    <div className="app">
      <Header notify={notify} />
      <SemesterTabs />

      <main className="layout">
        <aside className="panel panel-left" id="sec-courses">
          <CoursePanel
            catalog={catalog}
            catalogEstimated={catalogEstimated}
            sem={sem}
            semesters={semesters}
            onAdd={tryAdd}
            onRemove={handleRemove}
            onHover={setPreview}
            onManual={() => setManualOpen(true)}
          />
        </aside>

        <section className="center" id="sec-timetable">
          <div className="sem-toolbar">
            <div className="sem-title">
              <h2>
                {sem.label} <span className="sem-cal">{termLabel(sem, admissionYear)}</span>
              </h2>
              <div className="segmented" role="group" aria-label="학기 상태">
                <button className={plan.status === 'planned' ? 'on' : ''} onClick={() => setStatus(sem.key, 'planned')}>
                  계획 중
                </button>
                <button className={plan.status === 'done' ? 'on' : ''} onClick={() => setStatus(sem.key, 'done')}>
                  이수 완료
                </button>
              </div>
            </div>
            <div className="sem-controls">
              {plan.status === 'planned' && (
                <button className="btn btn-small btn-primary" onClick={() => setRecOpen(true)}>
                  자동 추천
                </button>
              )}
              <label className="field-inline">
                <span>개설강좌</span>
                <select
                  value={plan.catalogId === undefined ? '__auto' : (plan.catalogId ?? '')}
                  onChange={(e) =>
                    setCatalog(sem.key, e.target.value === '__auto' ? undefined : e.target.value || null)
                  }
                >
                  <option value="__auto">자동 ({catalog ? `${catalog.label}${catalogEstimated ? ' · 예상' : ''}` : '없음'})</option>
                  {CATALOGS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="">사용 안 함</option>
                </select>
              </label>
              <button
                className="btn btn-small"
                disabled={plan.courses.length === 0}
                onClick={() => {
                  const variant = variantsOf(plan).find((v) => v.id === activeVariantId(plan));
                  const multi = variantsOf(plan).length > 1;
                  const label = `${sem.label} · ${termLabel(sem, admissionYear)}${multi && variant ? ` · ${variant.name}` : ''}`;
                  exportTimetableImage({
                    title: label,
                    courses: plan.courses,
                    totalCredits: plan.courses.reduce((s, c) => s + c.credits, 0),
                    fileName: `시간표_${termLabel(sem, admissionYear)}${multi && variant ? `_${variant.name}` : ''}.png`,
                  })
                    .then(() => notify('시간표 이미지를 저장했어요.'))
                    .catch((e: Error) => notify(e.message, 'error'));
                }}
              >
                이미지 저장
              </button>
              <button
                className="btn btn-small btn-danger-ghost"
                disabled={plan.courses.length === 0}
                onClick={() => {
                  if (confirm(`${sem.label}의 과목을 모두 뺄까요?`)) clearSemester(sem.key);
                }}
              >
                학기 비우기
              </button>
            </div>
          </div>

          {plan.status === 'planned' && <VariantTabs semKey={sem.key} plan={plan} notify={notify} />}

          <Timetable courses={plan.courses} preview={preview} previewConflict={previewConflict} onRemove={handleRemove} onOpen={setDetailKey} />

          <SemesterCourseList
            courses={plan.courses}
            semKey={sem.key}
            status={plan.status}
            semesters={semesters}
            req={req}
            minCredits={minCredits}
            maxCredits={maxCredits}
            potentialMax={creditLimit.potential}
            limitReason={creditLimit.reason}
            onRemove={handleRemove}
            onGrade={(key, grade) => setGrade(sem.key, key, grade)}
          />
        </section>

        <aside className="panel panel-right" id="sec-req">
          <RequirementPanel req={req} progress={progress} semesters={semesters} onOpenMicrodegrees={() => setMdOpen(true)} />
        </aside>
      </main>

      <ManualCourseDialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onSubmit={(c) => {
          if (tryAdd(c, 'manual')) setManualOpen(false);
        }}
      />

      <RecommendDialog
        open={recOpen}
        onClose={() => setRecOpen(false)}
        sem={sem}
        plan={plan}
        catalog={catalog}
        catalogEstimated={catalogEstimated}
        semesters={semesters}
        req={req}
        requirementId={requirementId}
        maxCredits={maxCredits}
        potentialMax={creditLimit.potential}
        onApply={(courses, asNew) => {
          if (asNew) addVariant(sem.key, true);
          for (const c of courses) addCourse(sem.key, { ...c, source: 'catalog', catalogId: catalog?.id });
          setRecOpen(false);
          const credits = courses.reduce((s, c) => s + c.credits, 0);
          notify(`추천 과목 ${courses.length}개(${fmtCredits(credits)}학점)를 ${asNew ? '새 안에' : '지금 안에'} 담았어요.`);
        }}
      />

      {detail && (
        <CourseDetailDialog
          course={detail}
          onClose={() => setDetailKey(null)}
          onRemove={(key) => {
            setDetailKey(null);
            handleRemove(key);
          }}
        />
      )}

      <MicrodegreeDialog
        open={mdOpen}
        onClose={() => setMdOpen(false)}
        req={req}
        sem={sem}
        catalog={catalog}
        semesters={semesters}
        onAdd={(c) => tryAdd(c, 'catalog')}
      />

      <MobileNav
        items={[
          { id: 'sec-courses', label: '과목 담기' },
          { id: 'sec-timetable', label: '시간표', sub: `${sem.label.replace('학년 ', '-').replace('학기', '')} · ${fmtCredits(plan.courses.reduce((s, c) => s + c.credits, 0))}학점` },
          { id: 'sec-req', label: '졸업요건', sub: `${fmtCredits(progress.total.done + progress.total.planned)}/${req.totalCredits}` },
        ]}
      />

      {toast && (
        <div key={toast.id} className={`toast ${toast.kind}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
}
