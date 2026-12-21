import { useEffect, useMemo, useRef, useState } from 'react';
import type { Catalog, Course, Requirement, SemesterDef, SemesterPlan } from '../types';
import { findRequirement } from '../data';
import { fmtCredits, formatSlots } from '../lib/time';
import { useSessionState } from '../lib/useSessionState';
import {
  MD_CREDITS,
  MD_SOURCE,
  MICRODEGREES,
  axProgram,
  eligibility,
  isGeBased,
  isSwRelated,
  mdKind,
  mdProgress,
  sectionsIn,
  type MdCourse,
  type Microdegree,
} from '../lib/microdegree';

type Filter = 'all' | 'mine' | 'sw' | 'ge' | 'progress';
const FILTERS: [Filter, string][] = [
  ['all', '전체'],
  ['mine', '우리 학과 참여'],
  ['sw', '컴퓨터·SW 계열'],
  ['ge', '교양으로 채우는 과정'],
  ['progress', '진행 중'],
];

interface Props {
  open: boolean;
  onClose: () => void;
  req: Requirement;
  sem: SemesterDef;
  catalog: Catalog | null;
  semesters: Record<string, SemesterPlan>;
  onAdd: (c: Course) => boolean;
}

export function MicrodegreeDialog(p: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useSessionState<Filter>('md:filter', 'all');
  const [q, setQ] = useSessionState('md:q', '');
  /** 분반 목록을 펼친 과목 ("과정id|과목명") */
  const [openSections, setOpenSections] = useState<Set<string>>(new Set());

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p.open && !d.open) d.showModal();
    else if (!p.open && d.open) d.close();
  }, [p.open]);

  const homeDept = p.req.dept ?? '';
  const base = findRequirement(p.req.id);

  const rows = useMemo(() => {
    if (!p.open) return [];
    const ax = axProgram(base.axMicrodegree, homeDept);
    const all: Microdegree[] = [...(ax ? [ax] : []), ...MICRODEGREES];
    const rank = (m: Microdegree, done: number) =>
      (m.unconfirmed ? 0 : m.depts.includes(homeDept) ? 1 : done > 0 ? 2 : isSwRelated(m) ? 3 : isGeBased(m) ? 4 : 5) * 100 - done;
    return all
      .map((m) => ({ m, el: eligibility(m, homeDept), pr: mdProgress(m, p.semesters, homeDept) }))
      .sort((a, b) => rank(a.m, a.pr.done + a.pr.planned) - rank(b.m, b.pr.done + b.pr.planned));
  }, [p.open, p.semesters, homeDept, base.axMicrodegree]);

  const query = q.trim().replace(/\s+/g, '');
  const shown = rows.filter(({ m, pr }) => {
    if (filter === 'mine' && !m.depts.includes(homeDept)) return false;
    if (filter === 'sw' && !isSwRelated(m)) return false;
    if (filter === 'ge' && !isGeBased(m)) return false;
    if (filter === 'progress' && pr.done + pr.planned === 0) return false;
    if (!query) return true;
    const hay = [m.name, ...m.depts, ...m.groups.flatMap((g) => g.courses.map((c) => c.name))].join(' ').replace(/\s+/g, '');
    return hay.includes(query);
  });

  const toggleSections = (k: string) =>
    setOpenSections((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <dialog ref={ref} className="dialog rec-dialog md-dialog" onClose={p.onClose} onCancel={p.onClose}>
      <div className="rec-head">
        <h2>마이크로디그리 과정</h2>
        <button className="rec-x" onClick={p.onClose} aria-label="닫기">
          ×
        </button>
      </div>

      <div className="rec-body">
        <p className="rec-intro">
          정해진 과목 묶음 {MD_CREDITS}학점을 들으면 성적표·졸업증명서에 이수가 표기돼요. 2~6개 학기를 마친 학생이 매 학기 전
          (1월 말~2월 중순, 7월 말~8월 중순) DAP 기타신청에서 신청해요. 이수하려면 졸업요건의 이수 형태를 "마이크로디그리
          1개"로 바꿔 보세요 (주전공 60 + {MD_CREDITS}).
        </p>

        <div className="md-tools">
          <input
            type="search"
            className="search"
            placeholder="과정·학과·과목 이름으로 찾기"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="마이크로디그리 검색"
          />
          <div className="md-filters" role="group" aria-label="과정 거르기">
            {FILTERS.map(([id, label]) => (
              <button key={id} className={`md-filter ${filter === id ? 'on' : ''}`} onClick={() => setFilter(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <p className="muted md-count">
          {shown.length}개 과정 · 담기는 지금 보고 있는 <b>{p.sem.label}</b>에 들어가요. 개설강좌 자료에 없는 다른 학과 과목은 '+ 직접
          입력'으로 넣어 주세요.
        </p>

        {shown.map(({ m, el, pr }) => {
          const sum = pr.done + pr.planned;
          const pct = (n: number) => `${Math.min(100, (n / MD_CREDITS) * 100)}%`;
          return (
            <article key={m.id} className={`md-card ${el.ok ? '' : 'md-no'}`}>
              <div className="md-card-head">
                <h3>{m.name}</h3>
                {!m.unconfirmed && (
                  <span className={`badge ${mdKind(m) === 'single' ? 'tone-gray' : 'tone-sky'}`}>
                    {mdKind(m) === 'single' ? '단일형' : '연계형'}
                  </span>
                )}
                {m.unconfirmed && <span className="badge tone-amber">신청 가능 여부 확인 필요</span>}
                {m.note && <span className="badge tone-violet">{m.note}</span>}
              </div>
              <div className="md-depts">{m.depts.join(' · ')}</div>
              <div className={`md-elig ${el.ok ? '' : 'no'}`}>{el.text}</div>
              {isGeBased(m) && (
                <div className="md-elig">균형교양은 학기당 1과목, 자율교양은 1년에 1과목이라 {MD_CREDITS}학점을 채우려면 여러 학기가 걸려요.</div>
              )}

              <div className="md-prog">
                <div className="md-bar" aria-hidden="true">
                  <span className="md-bar-done" style={{ width: pct(pr.done) }} />
                  <span className="md-bar-plan" style={{ width: pct(pr.planned) }} />
                </div>
                <span className={pr.met ? 'md-met' : 'muted'}>
                  {fmtCredits(sum)}/{MD_CREDITS}학점
                  {pr.planned > 0 && ` (계획 ${fmtCredits(pr.planned)})`}
                  {sum > 0 && (pr.met ? ' · 조건을 다 채워요' : ` · ${pr.missing.join(', ')}`)}
                </span>
              </div>

              <details open={sum > 0 || undefined}>
                <summary>과목 {m.groups.reduce((s, g) => s + g.courses.length, 0)}개 보기</summary>
                {m.groups.map((g, gi) => (
                  <div key={gi} className="md-group">
                    {g.label && (
                      <div className="md-group-label">
                        {g.label}
                        {pr.byGroup[gi] > 0 && <span className="muted"> · {fmtCredits(pr.byGroup[gi])}학점</span>}
                      </div>
                    )}
                    <ul className="md-courses">
                      {g.courses.map((mc: MdCourse) => {
                        const hit = pr.hits.get(mc);
                        const k = `${m.id}|${mc.name}`;
                        const secs = hit ? [] : sectionsIn(p.catalog, mc, m, g, homeDept);
                        return (
                          <li key={mc.name}>
                            <div className="md-course">
                              <span className="md-course-name">{mc.name}</span>
                              <span className="muted">{mc.year}학년</span>
                              {hit ? (
                                <span className={`badge ${hit.done ? 'tone-green' : 'tone-amber'}`}>
                                  {hit.done ? `✓ ${hit.semLabel} 이수` : `${hit.semLabel}에 담음`}
                                </span>
                              ) : secs.length ? (
                                <button className="btn btn-small" onClick={() => toggleSections(k)} aria-expanded={openSections.has(k)}>
                                  이 학기 {secs.length}개 분반 {openSections.has(k) ? '▴' : '▾'}
                                </button>
                              ) : (
                                <span className="muted md-none">이 학기 개설강좌 자료에 없음</span>
                              )}
                            </div>
                            {!hit && openSections.has(k) && (
                              <ul className="md-sections">
                                {secs.map((c) => (
                                  <li key={c.key}>
                                    <span>
                                      {c.section}분반 · {c.slots.length ? formatSlots(c.slots) : c.online ? '사이버강좌' : '시간 미정'}
                                      {c.professor && ` · ${c.professor}`} · {fmtCredits(c.credits)}학점
                                    </span>
                                    <button className="btn btn-small btn-primary" onClick={() => p.onAdd(c)}>
                                      담기
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </details>
            </article>
          );
        })}
        {shown.length === 0 && <p className="rec-note">조건에 맞는 과정이 없어요.</p>}
        <p className="muted md-source">출처: {MD_SOURCE}, 마이크로디그리 과정의 신청 및 이수방법 (2026)</p>
      </div>
    </dialog>
  );
}
