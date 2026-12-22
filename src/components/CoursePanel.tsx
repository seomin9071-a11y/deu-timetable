import { useMemo } from 'react';
import type { Catalog, Course, SemesterDef, SemesterPlan } from '../types';
import {
  BALANCE_AREAS,
  CATALOG_CATEGORIES,
  CATEGORY_META,
  CATEGORY_ORDER,
  CURRICULUM,
  curriculumToCourse,
  findRequirement,
  findSemester,
} from '../data';
import { useSessionState } from '../lib/useSessionState';
import { useStore } from '../store';
import { AdviceFlags } from './AdviceFlags';
import { checkCourse, isOffTerm } from '../lib/check';
import { DAY_LABELS, buildingsOf, fmtCredits, formatSlots, roomsOf } from '../lib/time';
import { courseColor } from '../lib/color';
import { CategoryBadge } from './CategoryBadge';
import { SyllabusLink } from './SyllabusLink';

interface Props {
  catalog: Catalog | null;
  catalogEstimated: boolean;
  sem: SemesterDef;
  semesters: Record<string, SemesterPlan>;
  onAdd: (c: Course, source: 'catalog' | 'curriculum') => void;
  onRemove: (key: string) => void;
  onHover: (c: Course | null) => void;
  onManual: () => void;
}

type Source = 'catalog' | 'curriculum';
/** 카탈로그에서 학과 배정이 아닌 일반 교양 분반의 dept 값 (목록에서 뒤로 보냄) */
const GENERAL_DEPT = '교양';
const GE_CATEGORIES = new Set(['COMMON', 'SERIES', 'BALANCE', 'AUTO']);
/** 학기 필터: AUTO = 지금 보는 학기와 같은 학기 과목, OTHER = 반대 학기 과목 */
type TermPick = 'AUTO' | 'OTHER' | 'ALL';
/** 영역 필터를 보여 줄 이수구분 */
const AREA_CATEGORIES = new Set(['BALANCE', 'SERIES']);
/** 건물 필터: 강의실이 없는 과목(사이버·시간 미정) */
const NO_BUILDING = '__none';
const areaRank = (a: string) => {
  const i = BALANCE_AREAS.findIndex((b) => a.startsWith(b));
  return i < 0 ? 99 : i;
};

export function CoursePanel({ catalog, catalogEstimated, sem, semesters, onAdd, onRemove, onHover, onManual }: Props) {
  const requirementId = useStore((s) => s.requirementId);
  const [source, setSource] = useSessionState<Source>('source', 'catalog');
  const [q, setQ] = useSessionState('q', '');
  const [cat, setCat] = useSessionState('cat', 'ALL');
  const [year, setYear] = useSessionState('year', 'ALL');
  const [day, setDay] = useSessionState('day', 'ALL');
  const [deptPick, setDept] = useSessionState('dept', 'ALL');
  const [termPick, setTermPick] = useSessionState<TermPick>('term', 'AUTO');
  const [areaPick, setArea] = useSessionState('area', 'ALL');
  const [buildingPick, setBuilding] = useSessionState('building', 'ALL');
  const [hideBlocked, setHideBlocked] = useSessionState('hideBlocked', false);
  const [hideTaken, setHideTaken] = useSessionState('hideTaken', true);
  const axCodes = useMemo(() => new Set(findRequirement(requirementId).axMicrodegree?.codes ?? []), [requirementId]);
  const countRules = useMemo(() => {
    const r = findRequirement(requirementId);
    return { onePerYear: r.onePerYear, onePerSemester: r.onePerSemester, yearGated: r.yearGated, requiredCourses: r.requiredCourses };
  }, [requirementId]);

  const effectiveSource: Source = source === 'catalog' && !catalog ? 'curriculum' : source;
  const baseCourses = useMemo(
    () => (effectiveSource === 'catalog' ? (catalog?.courses ?? []) : CURRICULUM.courses.map(curriculumToCourse)),
    [effectiveSource, catalog],
  );
  // 영역 필터: 균형·계열교양을 골랐을 때만, 그 이수구분에 있는 영역으로
  const areaOptions = useMemo(
    () =>
      AREA_CATEGORIES.has(cat)
        ? [...new Set(baseCourses.filter((c) => c.category === cat && c.area).map((c) => c.area!))].sort(
            (a, b) => areaRank(a) - areaRank(b) || a.localeCompare(b, 'ko'),
          )
        : [],
    [baseCourses, cat],
  );
  const area = areaOptions.includes(areaPick) ? areaPick : 'ALL';
  // 건물 필터: 과목이 많은 건물부터
  const buildingOptions = useMemo(() => {
    const count = new Map<string, number>();
    for (const c of catalog?.courses ?? []) for (const b of buildingsOf(c.slots)) count.set(b, (count.get(b) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([b]) => b);
  }, [catalog]);
  const building = buildingPick === NO_BUILDING || buildingOptions.includes(buildingPick) ? buildingPick : 'ALL';
  const catalogCodes = useMemo(() => new Set(catalog?.courses.map((c) => c.code) ?? []), [catalog]);
  // 개설학과 필터: 학과 배정 분반만 (교양은 이수구분 필터로 골라요)
  const deptGroups = useMemo(
    () => [...new Set((catalog?.courses ?? []).map((c) => c.dept ?? ''))].filter((d) => d && d !== GENERAL_DEPT),
    [catalog],
  );
  // 학기를 바꿔 그 학과가 없는 카탈로그가 되면 "전체"로 취급
  const dept = deptPick === 'ALL' || deptGroups.includes(deptPick) ? deptPick : 'ALL';
  const otherTerm = sem.term === 1 ? 2 : 1;
  // 계절학기는 학기 구분 없이 전체
  const wantTerm: 1 | 2 | null = sem.seasonal || termPick === 'ALL' ? null : termPick === 'AUTO' ? (sem.term as 1 | 2) : otherTerm;

  const filtered =
    q.trim() !== '' ||
    [cat, year, day, dept, area, building].some((v) => v !== 'ALL') ||
    (!sem.seasonal && termPick !== 'AUTO') ||
    hideBlocked ||
    !hideTaken;
  const resetFilters = () => {
    setQ('');
    setCat('ALL');
    setYear('ALL');
    setDay('ALL');
    setDept('ALL');
    setTermPick('AUTO');
    setArea('ALL');
    setBuilding('ALL');
    setHideBlocked(false);
    setHideTaken(true);
  };

  const { items, takenCount } = useMemo(() => {
    const query = q.trim().toLowerCase();
    const matched = baseCourses
      .filter((c) => {
        if (wantTerm != null && isOffTerm(c.code, wantTerm, sem.key, semesters)) return false;
        if (cat !== 'ALL' && c.category !== cat) return false;
        if (area !== 'ALL' && c.area !== area) return false;
        if (year !== 'ALL') {
          // 교양은 '그 학년부터 수강 가능'이라 선택 학년 이하를 모두 보여 주고, 전공은 권장 학년만
          const ok = GE_CATEGORIES.has(c.category) ? (c.year ?? 1) <= Number(year) : String(c.year ?? '') === year;
          if (!ok) return false;
        }
        if (effectiveSource === 'catalog') {
          if (day !== 'ALL' && !c.slots.some((s) => String(s.day) === day)) return false;
          if (dept !== 'ALL' && c.dept !== dept) return false;
          if (building !== 'ALL') {
            const bs = buildingsOf(c.slots);
            if (building === NO_BUILDING ? bs.length > 0 : !bs.includes(building)) return false;
          }
        }
        if (query && ![c.name, c.code, c.professor ?? '', c.area ?? ''].some((t) => t.toLowerCase().includes(query)))
          return false;
        return true;
      })
      .map((c) => ({ c, chk: checkCourse(c, sem.key, semesters, countRules) }));
    // 이미 들은 과목(이수 완료했거나 앞 학기에 담은 과목)은 기본으로 숨겨요. 재수강하려면 체크를 풀면 돼요
    const isTaken = ({ chk }: (typeof matched)[number]) => chk.taken && !chk.added;
    const list = matched
      .filter((x) => !hideTaken || !isTaken(x))
      // 숨기기: 시간이 겹치거나 같은 과목이 이미 이 학기에 있거나,
      // 과목 수 제한(자율교양 1년 1과목, 계열·균형교양 학기당 1과목)에 걸린 경우
      .filter(
        ({ chk }) =>
          !hideBlocked ||
          chk.added ||
          (!chk.conflicts.length && !chk.otherSection && !chk.countLimit && !chk.tooEarly),
      )
      .sort(
        (a, b) =>
          Number(a.c.dept === GENERAL_DEPT) - Number(b.c.dept === GENERAL_DEPT) ||
          CATEGORY_ORDER.indexOf(a.c.category) - CATEGORY_ORDER.indexOf(b.c.category) ||
          (a.c.year ?? 0) - (b.c.year ?? 0) ||
          a.c.name.localeCompare(b.c.name, 'ko') ||
          a.c.section.localeCompare(b.c.section),
      );
    return { items: list, takenCount: new Set(matched.filter(isTaken).map((x) => x.c.code)).size };
  }, [effectiveSource, baseCourses, wantTerm, sem, q, cat, area, year, day, dept, building, hideBlocked, hideTaken, semesters, countRules]);

  const shown = items.slice(0, 300);

  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h2>과목 담기</h2>
        <button className="btn btn-small" onClick={onManual}>
          + 직접 입력
        </button>
      </div>

      <div className="segmented full" role="tablist">
        <button
          className={effectiveSource === 'catalog' ? 'on' : ''}
          disabled={!catalog}
          onClick={() => setSource('catalog')}
          title={catalog ? '' : '이 학기 개설강좌 데이터가 없어요'}
        >
          개설강좌 {catalog ? `(${catalog.year}-${catalog.term})` : ''}
        </button>
        <button className={effectiveSource === 'curriculum' ? 'on' : ''} onClick={() => setSource('curriculum')}>
          교육과정 전체
        </button>
      </div>
      <div className="source-hint">
        {effectiveSource === 'catalog' ? (
          catalogEstimated ? (
            <>⚠ 이 학기 시간표가 아직 없어 <b>{catalog?.label}</b> 기준 <b>예상</b>이에요.</>
          ) : (
            <>시간표에 실제 요일·교시로 들어가요.</>
          )
        ) : (
          <>편람 과목이에요. 시간 없이 학점만 담겨요{catalog ? ' (개설강좌 탭에 있으면 분반을 고르세요)' : ''}.</>
        )}
      </div>

      <div className="filters">
        <input className="search" placeholder="과목명 · 교수 · 교과목번호 · 영역" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="filter-row">
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="이수구분">
            <option value="ALL">구분 전체</option>
            {CATALOG_CATEGORIES.map((id) => (
              <option key={id} value={id}>
                {CATEGORY_META[id].label}
              </option>
            ))}
          </select>
          <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="학년">
            <option value="ALL">학년 전체</option>
            {[1, 2, 3, 4].map((y) => (
              <option key={y} value={String(y)}>
                {y}학년
              </option>
            ))}
          </select>
          <select
            value={sem.seasonal ? 'ALL' : termPick}
            disabled={sem.seasonal}
            onChange={(e) => setTermPick(e.target.value as TermPick)}
            aria-label="학기"
            title="편람의 개설학기 기준이에요. 계열·균형·자율교양은 학기 구분이 없어 항상 보여요."
          >
            {!sem.seasonal && <option value="AUTO">{sem.term}학기 과목</option>}
            {!sem.seasonal && <option value="OTHER">{otherTerm}학기 과목</option>}
            <option value="ALL">학기 전체</option>
          </select>
        </div>
        {areaOptions.length > 0 && (
          <div className="filter-row">
            <select className="full" value={area} onChange={(e) => setArea(e.target.value)} aria-label="영역">
              <option value="ALL">{CATEGORY_META[cat].label} 영역 전체</option>
              {areaOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        )}
        {effectiveSource === 'catalog' && (
          <div className="filter-row">
            <select value={day} onChange={(e) => setDay(e.target.value)} aria-label="요일">
              <option value="ALL">요일 전체</option>
              {DAY_LABELS.map((d, i) => (
                <option key={d} value={String(i)}>
                  {d}요일
                </option>
              ))}
            </select>
            <select
              className={deptGroups.length > 1 ? '' : 'grow'}
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              aria-label="건물"
            >
              <option value="ALL">건물 전체</option>
              {buildingOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
              <option value={NO_BUILDING}>사이버·시간 없음</option>
            </select>
            {deptGroups.length > 1 && (
              <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="개설학과">
                <option value="ALL">학과 전체</option>
                {deptGroups.map((g) => (
                  <option key={g} value={g}>
                    {g.replace('소프트웨어융합대학', '소융대')}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="filter-toggles">
          <label className="toggle small" title="이수 완료했거나 앞 학기에 담은 과목이에요. 재수강할 때는 체크를 푸세요.">
            <input type="checkbox" checked={hideTaken} onChange={(e) => setHideTaken(e.target.checked)} />
            <span>이미 들은 과목 숨기기{hideTaken && takenCount > 0 ? ` (${takenCount})` : ''}</span>
          </label>
          <label className="toggle small" title="시간이 겹치거나 과목 수 제한에 걸린 과목이에요.">
            <input type="checkbox" checked={hideBlocked} onChange={(e) => setHideBlocked(e.target.checked)} />
            <span>담을 수 없는 과목 숨기기</span>
          </label>
        </div>
      </div>

      <div className="list-meta">
        <span>
          {items.length}개 과목{items.length > shown.length ? ` · 상위 ${shown.length}개 표시 (검색으로 좁혀 보세요)` : ''}
        </span>
        <button className="filter-reset" disabled={!filtered} onClick={resetFilters}>
          ↺ 필터 초기화
        </button>
      </div>
      <ul className="course-list">
        {shown.map(({ c, chk }) => {
          const blocked = !chk.added && (chk.conflicts.length > 0 || !!chk.otherSection || !!chk.countLimit || !!chk.tooEarly);
          const rooms = roomsOf(c.slots);
          return (
            <li
              key={c.key}
              className={`ci ${chk.added ? 'added' : ''} ${blocked ? 'blocked' : ''}`}
              onMouseEnter={() => !chk.added && c.slots.length > 0 && onHover(c)}
              onMouseLeave={() => onHover(null)}
              onClick={() => (chk.added ? onRemove(c.key) : onAdd(c, effectiveSource))}
            >
              <span className="ci-color" style={{ background: courseColor(c.code).border }} />
              <div className="ci-main">
                <div className="ci-title">
                  {c.name}
                  {c.section !== '-' && <span className="ci-sec">{c.section}분반</span>}
                </div>
                <div className="ci-meta">
                  <CategoryBadge category={c.category} />
                  {c.area && <span className="area">{c.area}</span>}
                  <span>{fmtCredits(c.credits)}학점</span>
                  {c.professor && <span>· {c.professor}</span>}
                  {c.year && <span>· {c.year}학년</span>}
                </div>
                {c.slots.length > 0 ? (
                  <div className="ci-time">
                    {formatSlots(c.slots)}
                    {rooms && <span className="muted"> · {rooms}</span>}
                  </div>
                ) : (
                  effectiveSource === 'catalog' && <div className="ci-time">{c.online ? '온라인' : '시간 미정'}</div>
                )}
                {c.note && <div className="ci-note">{c.note}</div>}
                <div className="ci-flags">
                  {chk.conflicts.length > 0 && !chk.added && (
                    <span className="flag flag-red">겹침: {chk.conflicts.map((x) => x.name).join(', ')}</span>
                  )}
                  {chk.otherSection && !chk.added && <span className="flag flag-red">이미 담음</span>}
                  {chk.tooEarly && !chk.added && (
                    <span className="flag flag-red">{chk.tooEarly}학년부터 들을 수 있어요</span>
                  )}
                  {chk.countLimit && !chk.added && (
                    <span className="flag flag-red">
                      {CATEGORY_META[c.category]?.label}{' '}
                      {chk.countLimit.scope === 'year'
                        ? `1년 1과목 · ${findSemester(chk.countLimit.semKey).label}에 ${chk.countLimit.course.name}`
                        : `학기당 1과목 · 이 학기에 ${chk.countLimit.course.name}`}
                    </span>
                  )}
                  {chk.completedIn.length > 0 && (
                    <span className="flag flag-green">
                      {chk.completedIn.map((k) => findSemester(k).label).join(', ')} 이수
                    </span>
                  )}
                  {chk.takenIn.length > chk.completedIn.length && (
                    <span className="flag flag-amber">
                      {chk.takenIn
                        .filter((k) => !chk.completedIn.includes(k))
                        .map((k) => findSemester(k).label)
                        .join(', ')}
                      에 담음
                    </span>
                  )}
                  {effectiveSource === 'curriculum' && catalogCodes.has(c.code) && (
                    <span className="flag flag-blue">개설강좌 있음</span>
                  )}
                  {axCodes.has(c.code) && <span className="flag flag-violet">AX 마이크로디그리</span>}
                  {!chk.added && (
                    <AdviceFlags course={c} semKey={sem.key} semesters={semesters} requirementId={requirementId} />
                  )}
                </div>
              </div>
              <div className="ci-actions">
                <button
                  className={`ci-btn ${chk.added ? 'remove' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (chk.added) onRemove(c.key);
                    else onAdd(c, effectiveSource);
                  }}
                >
                  {chk.added ? '빼기' : '담기'}
                </button>
                {c.syllabus && <SyllabusLink url={c.syllabus} />}
              </div>
            </li>
          );
        })}
        {items.length === 0 && (
          <li className="empty">
            {hideTaken && takenCount > 0 ? '이미 들은 과목만 있어서 숨겼어요.' : '조건에 맞는 과목이 없어요.'}
          </li>
        )}
      </ul>
    </div>
  );
}
