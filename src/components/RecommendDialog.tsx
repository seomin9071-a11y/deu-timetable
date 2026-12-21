import { useEffect, useMemo, useRef } from 'react';
import type { Catalog, Course, PlannedCourse, Requirement, SemesterDef, SemesterPlan } from '../types';
import { useSessionState } from '../lib/useSessionState';
import { DEFAULT_DAY_PREFS, dayListLabel, recommend, type DayPref, type RecOptions, type RecPlan } from '../lib/recommend';
import { DAY_LABELS, fmtCredits, formatSlots, periodRowEnd, periodStart } from '../lib/time';
import { courseColor } from '../lib/color';
import { CategoryBadge } from './CategoryBadge';

interface Props {
  open: boolean;
  onClose: () => void;
  sem: SemesterDef;
  plan: SemesterPlan;
  catalog: Catalog | null;
  catalogEstimated: boolean;
  semesters: Record<string, SemesterPlan>;
  req: Requirement;
  requirementId: string;
  maxCredits: number;
  /** 직전 학기 성적이 아직 없을 때 성적에 따라 늘어날 수 있는 최대 신청학점 */
  potentialMax?: number;
  /** 추천 조합을 담기: asNewVariant면 지금 안을 복제한 새 안에 담아요 */
  onApply: (courses: Course[], asNewVariant: boolean) => void;
}

const PREF_LABEL: Record<DayPref, string> = { any: '상관없음', off: '공강', am: '오전만', pm: '오후만' };
const PREFS = Object.keys(PREF_LABEL) as DayPref[];

export function RecommendDialog(p: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [dayPrefs, setDayPrefs] = useSessionState<DayPref[]>('rec:days', DEFAULT_DAY_PREFS);
  const [avoidFirst, setAvoidFirst] = useSessionState('rec:avoidFirst', false);
  const [fewerDays, setFewerDays] = useSessionState('rec:fewerDays', false);
  const [includeOnline, setIncludeOnline] = useSessionState('rec:online', true);
  const [includeUpper, setIncludeUpper] = useSessionState('rec:upper', false);
  /** 'MAX' = 이 학기 최대 신청학점 */
  const [targetPick, setTargetPick] = useSessionState<number | 'MAX'>('rec:target', 'MAX');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p.open && !d.open) d.showModal();
    else if (!p.open && d.open) d.close();
  }, [p.open]);

  // 직전 학기 성적이 아직 없으면 성적 우수(23학점)를 가정한 최대까지 고를 수 있어요
  const top = p.potentialMax ?? p.maxCredits;
  const target = targetPick === 'MAX' ? top : Math.min(targetPick, top);
  const opts: RecOptions = useMemo(
    () => ({ dayPrefs, avoidFirst, fewerDays, includeOnline, includeUpper, targetCredits: target }),
    [dayPrefs, avoidFirst, fewerDays, includeOnline, includeUpper, target],
  );
  const result = useMemo(
    () =>
      p.open
        ? recommend({
            catalog: p.catalog,
            catalogEstimated: p.catalogEstimated,
            sem: p.sem,
            semesters: p.semesters,
            req: p.req,
            requirementId: p.requirementId,
            maxCredits: top,
            opts,
          })
        : null,
    [p.open, p.catalog, p.catalogEstimated, p.sem, p.semesters, p.req, p.requirementId, top, opts],
  );

  const targets: number[] = [];
  for (let n = top - 1; n >= 12; n--) targets.push(n);

  return (
    <dialog ref={ref} className="dialog rec-dialog" onClose={p.onClose} onCancel={p.onClose}>
      <div className="rec-head">
        <h2>자동 추천 · {p.sem.label}</h2>
        <button className="rec-x" onClick={p.onClose} aria-label="닫기">
          ×
        </button>
      </div>

      <div className="rec-body">
        <p className="rec-intro">
          지금 담은 과목은 그대로 두고, 조건에 맞춰 더 담을 과목을 골라요. 졸업요건에서 모자란 영역과 필수 과목부터
          채우고, 시간 충돌·학기당 과목 수·이미 들은 과목은 알아서 피해요.
        </p>

        <fieldset className="rec-cond">
          <legend>요일</legend>
          <div className="rec-days">
            {DAY_LABELS.map((d, i) => (
              <label key={d} className={`rec-day pref-${dayPrefs[i] ?? 'any'}`}>
                <span>{d}</span>
                <select
                  value={dayPrefs[i] ?? 'any'}
                  onChange={(e) => setDayPrefs(dayPrefs.map((v, j) => (j === i ? (e.target.value as DayPref) : v)))}
                  aria-label={`${d}요일 조건`}
                >
                  {PREFS.map((v) => (
                    <option key={v} value={v}>
                      {PREF_LABEL[v]}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="rec-opts">
            <label className="field-inline">
              <span>목표 학점</span>
              <select
                value={targetPick === 'MAX' ? 'MAX' : String(target)}
                onChange={(e) => setTargetPick(e.target.value === 'MAX' ? 'MAX' : Number(e.target.value))}
              >
                <option value="MAX">최대 ({top}{p.potentialMax ? ' · 성적 우수 시' : ''})</option>
                {targets.map((n) => (
                  <option key={n} value={n}>
                    {n}학점{p.potentialMax && n === p.maxCredits ? ' (기본 최대)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="toggle small">
              <input type="checkbox" checked={avoidFirst} onChange={(e) => setAvoidFirst(e.target.checked)} />
              <span>1교시 피하기</span>
            </label>
            <label className="toggle small">
              <input type="checkbox" checked={fewerDays} onChange={(e) => setFewerDays(e.target.checked)} />
              <span>등교일 줄이기</span>
            </label>
            <label className="toggle small">
              <input type="checkbox" checked={includeOnline} onChange={(e) => setIncludeOnline(e.target.checked)} />
              <span>사이버강좌 포함</span>
            </label>
            <label className="toggle small" title="같은 학기에 열리는 다음 학년 전공선택도 후보에 넣어요">
              <input type="checkbox" checked={includeUpper} onChange={(e) => setIncludeUpper(e.target.checked)} />
              <span>윗학년 전공 포함</span>
            </label>
          </div>
        </fieldset>

        {p.potentialMax && target > p.maxCredits && (
          <p className="rec-note">
            직전 학기 성적이 아직 없어서, 평점 4.3 이상이라고 보고 최대 {p.potentialMax}학점까지 채웠어요. 아니라면 목표
            학점을 {p.maxCredits}학점으로 바꿔 주세요.
          </p>
        )}
        {result?.notes.map((n) => (
          <p key={n} className="rec-note">
            {n}
          </p>
        ))}

        {result?.plans.map((plan, i) => (
          <PlanCard
            key={plan.items.map((x) => x.course.key).join(',')}
            index={i}
            plan={plan}
            existing={p.plan.courses}
            onApply={(asNew) => p.onApply(plan.items.map((x) => x.course), asNew)}
          />
        ))}
      </div>
    </dialog>
  );
}

function PlanCard({
  index,
  plan,
  existing,
  onApply,
}: {
  index: number;
  plan: RecPlan;
  existing: PlannedCourse[];
  onApply: (asNewVariant: boolean) => void;
}) {
  const added = plan.items.reduce((s, x) => s + x.course.credits, 0);
  const offDays = [0, 1, 2, 3, 4].filter((d) => !plan.days.includes(d));
  return (
    <section className="rec-plan">
      <div className="rec-plan-head">
        <h3>추천 {index + 1}</h3>
        <span className="rec-plan-sum">
          +{fmtCredits(added)}학점 → 신청 {fmtCredits(plan.limitTotal)}학점 · 등교 {plan.days.length}일
          {offDays.length > 0 && ` (${dayListLabel(offDays)} 공강)`}
        </span>
      </div>
      <div className="rec-fills">
        {plan.fills.map((f) => (
          <span key={f.label}>
            {f.label} {fmtCredits(f.credits)}
          </span>
        ))}
      </div>
      <div className="rec-plan-grid">
        <MiniWeek existing={existing} added={plan.items.map((x) => x.course)} />
        <ul className="rec-items">
          {plan.items.map(({ course: c, reason }) => (
            <li key={c.key}>
              <div className="rec-item-top">
                <CategoryBadge category={c.category} />
                <b>{c.name}</b>
                <span className="muted">
                  {fmtCredits(c.credits)}학점{c.professor ? ` · ${c.professor}` : ''}
                </span>
              </div>
              <div className="rec-item-sub">
                {c.slots.length ? formatSlots(c.slots) : c.online ? '사이버강좌' : '시간 미정'} · {reason}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="rec-actions">
        <button className="btn btn-small" onClick={() => onApply(false)}>
          지금 안에 담기
        </button>
        <button className="btn btn-small btn-primary" onClick={() => onApply(true)}>
          새 안으로 담기
        </button>
      </div>
    </section>
  );
}

/** 작은 주간 시간표: 이미 담은 과목은 회색, 추천 과목은 색으로 */
function MiniWeek({ existing, added }: { existing: Course[]; added: Course[] }) {
  const all = [...existing, ...added];
  const slots = all.flatMap((c) => c.slots);
  const start = periodStart(1);
  const end = Math.max(periodRowEnd(9), ...slots.map((s) => s.end));
  const span = end - start;
  const dayCount = slots.some((s) => s.day === 5) ? 6 : 5;
  const block = (c: Course, isNew: boolean) =>
    c.slots.map((s, i) => {
      const col = courseColor(c.code);
      return (
        <div
          key={`${c.key}-${i}`}
          className={`mini-block ${isNew ? 'new' : 'old'}`}
          style={{
            left: `${(s.day / dayCount) * 100}%`,
            width: `${100 / dayCount}%`,
            top: `${((s.start - start) / span) * 100}%`,
            height: `${((s.end - s.start) / span) * 100}%`,
            ...(isNew ? { background: col.bg, borderColor: col.border, color: col.text } : {}),
          }}
          title={c.name}
        >
          <span>{c.name}</span>
        </div>
      );
    });
  return (
    <div className="mini-week" style={{ ['--days' as string]: dayCount }}>
      <div className="mini-days">
        {DAY_LABELS.slice(0, dayCount).map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mini-body">
        {existing.flatMap((c) => block(c, false))}
        {added.flatMap((c) => block(c, true))}
      </div>
    </div>
  );
}
