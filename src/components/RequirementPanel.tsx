import type { Requirement, SemesterPlan } from '../types';
import type { AreaRuleStatus, CategoryProgress, Progress } from '../lib/progress';
import { SEMESTERS, findRequirement, findSemester } from '../data';
import { fmtCredits } from '../lib/time';
import { useStore } from '../store';
import { fmtGpa } from '../lib/grades';

/** 이수 형태 고르기 + 바뀐 학점 요약 */
function TrackPicker({ req, onOpenMicrodegrees }: { req: Requirement; onOpenMicrodegrees?: () => void }) {
  const trackId = useStore((s) => s.track);
  const useAx = useStore((s) => s.useAx);
  const setTrack = useStore((s) => s.setTrack);
  const setUseAx = useStore((s) => s.setUseAx);
  const base = findRequirement(req.id);
  const tracks = base.tracks ?? [];
  if (tracks.length < 2) return null;
  const track = tracks.find((t) => t.id === trackId) ?? tracks[0];
  const free = req.categories.find((c) => c.absorbsSurplusOf)?.min;
  const ax = base.axMicrodegree;

  return (
    <div className="track">
      <label className="track-pick">
        <span>이수 형태</span>
        <select value={track.id} onChange={(e) => setTrack(e.target.value)}>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <div className="track-sum">
        주전공 <b>{track.majorReq + track.majorElec}</b> (전필 {track.majorReq} / 전선 {track.majorElec})
        {track.extra && (
          <>
            {' '}
            + {track.extra.name} <b>{track.extra.min}</b>
          </>
        )}
        {free != null && <> · 그 밖의 학점 {free}</>}
      </div>
      {onOpenMicrodegrees && (
        <button className="btn btn-small md-open" onClick={onOpenMicrodegrees}>
          마이크로디그리 과정 목록 보기
        </button>
      )}
      {track.axEligible && ax && (
        <label className="toggle small">
          <input type="checkbox" checked={useAx} onChange={(e) => setUseAx(e.target.checked)} />
          <span>
            {ax.name} 과목으로 채우기 ({ax.count}과목 · {ax.credits}학점 · 신청 가능 여부 확인 필요)
          </span>
        </label>
      )}
      {track.extra && (
        <div className="track-note">
          {track.axEligible && useAx && ax
            ? `배지 붙은 ${ax.name} 과목 중 전공선택 과목이 마이크로디그리 칸을 먼저 채우고, 그만큼 전공 학점에서 빠지는 것으로 계산해요 (전필인 Python·머신러닝은 전필에 남겨요). 전공 학점과 겹쳐 인정되는지는 학교에 확인이 필요해요. `
            : ''}
          다른 학과 과목은 '+ 직접 입력'에서 이수구분을 {track.extra.id === 'MD' ? '마이크로디그리' : '제2전공'}로 넣으면 이 칸에 들어가요.
        </div>
      )}
    </div>
  );
}

function Bar({ min, done, planned }: { min: number; done: number; planned: number }) {
  const donePct = min > 0 ? Math.min(100, (done / min) * 100) : 0;
  const planPct = min > 0 ? Math.min(100 - donePct, (planned / min) * 100) : 0;
  return (
    <div className="bar">
      <div className="bar-done" style={{ width: `${donePct}%` }} />
      <div className="bar-plan" style={{ width: `${planPct}%` }} />
    </div>
  );
}

function Row({
  name,
  min,
  done,
  planned,
  hint,
}: {
  name: string;
  min: number;
  done: number;
  planned: number;
  hint?: string;
}) {
  const sum = done + planned;
  const met = min > 0 && sum >= min;
  const metDone = min > 0 && done >= min;
  return (
    <div className="req-row">
      <div className="req-row-top">
        <span className="req-name">{name}</span>
        <span className={`req-num ${met ? 'met' : ''}`}>
          {min > 0 ? (
            <>
              <b>{fmtCredits(sum)}</b> / {min}
              {metDone ? ' ✓' : met ? ' (계획 포함)' : ''}
            </>
          ) : (
            <>
              <b>{fmtCredits(sum)}</b>학점
            </>
          )}
        </span>
      </div>
      {min > 0 && <Bar min={min} done={done} planned={planned} />}
      {min > 0 && sum < min && <div className="req-left">{fmtCredits(min - sum)}학점 더 필요</div>}
      {hint && <div className="req-hint">{hint}</div>}
    </div>
  );
}

const SEM_HINT = '한 학기에 1과목만 들을 수 있어요';

const statusMark = (s: 'done' | 'planned' | 'missing') => (s === 'done' ? '✓' : s === 'planned' ? '◐' : '○');
const ruleStatus = (r: AreaRuleStatus) =>
  r.done >= r.minCount ? 'done' : r.done + r.planned >= r.minCount ? 'planned' : 'missing';

const AREA_COLORS: Record<string, string> = {
  '1영역': '#2563eb',
  '2영역': '#0d9488',
  '3영역': '#d97706',
  '4영역': '#7c3aed',
  공통영역: '#475569',
};
const areaColor = (a: string) => AREA_COLORS[a] ?? '#94a3b8';

/** 이름·숫자 줄 (Row와 같은 모양) */
function RowTop({ name, min, sum, done }: { name: string; min: number; sum: number; done: number }) {
  const met = sum >= min;
  return (
    <div className="req-row-top">
      <span className="req-name">{name}</span>
      <span className={`req-num ${met ? 'met' : ''}`}>
        <b>{fmtCredits(sum)}</b> / {min}
        {done >= min ? ' ✓' : met ? ' (계획 포함)' : ''}
      </span>
    </div>
  );
}

/** 균형교양: 영역별로 색을 나눈 막대 + 영역 조건 */
function AreaRow({ cat, rules, hint }: { cat: CategoryProgress; rules: AreaRuleStatus[]; hint?: string }) {
  const sum = cat.done + cat.planned;
  const pct = (n: number) => (cat.min > 0 ? (n / cat.min) * 100 : 0);
  let left = 100;
  const segs = cat.areas!.flatMap((a) => {
    const d = Math.min(left, pct(a.done));
    left -= d;
    const p = Math.min(left, pct(a.planned));
    left -= p;
    return [
      { key: `${a.area}-d`, w: d, color: areaColor(a.area), plan: false },
      { key: `${a.area}-p`, w: p, color: areaColor(a.area), plan: true },
    ];
  });
  return (
    <div className="req-row">
      <RowTop name={cat.name} min={cat.min} sum={sum} done={cat.done} />
      <div className="bar">
        {segs
          .filter((s) => s.w > 0)
          .map((s) => (
            <div
              key={s.key}
              className={s.plan ? 'bar-seg plan' : 'bar-seg'}
              style={{ width: `${s.w}%`, ['--seg' as string]: s.color }}
            />
          ))}
      </div>
      {sum < cat.min && <div className="req-left">{fmtCredits(cat.min - sum)}학점 더 필요</div>}
      {hint && <div className="req-hint">{hint}</div>}
      {cat.areas!.length > 0 && (
        <div className="area-legend">
          {cat.areas!.map((a) => (
            <span key={a.area}>
              <i style={{ background: areaColor(a.area) }} />
              {a.area} <b>{fmtCredits(a.done + a.planned)}</b>
            </span>
          ))}
        </div>
      )}
      {rules.length > 0 && (
        <ul className="req-checklist inline">
          {rules.map((r) => {
            const s = ruleStatus(r);
            return (
              <li key={r.id} className={s}>
                <span className="req-check">{statusMark(s)}</span>
                <span className="req-check-name">{r.name.replace(/^균형교양 /, '')}</span>
                <span className="muted">
                  {r.done + r.planned}/{r.minCount}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** 자율교양: 1년(학년)에 1과목만 */
function PerYearRow({ cat }: { cat: CategoryProgress }) {
  const sum = cat.done + cat.planned;
  const byYear = new Map(cat.perYear!.map((p) => [p.year, p]));
  return (
    <div className="req-row">
      <RowTop name={cat.name} min={cat.min} sum={sum} done={cat.done} />
      <Bar min={cat.min} done={cat.done} planned={cat.planned} />
      {sum < cat.min && <div className="req-left">{fmtCredits(cat.min - sum)}학점 더 필요</div>}
      <div className="per-year">
        <span className="per-year-rule">1년(학년)에 1과목만 들을 수 있어요</span>
        <div className="per-year-chips">
          {/* 자율교양은 2학년부터 들을 수 있어서 1학년 칸은 담은 과목이 있을 때만 보여요 */}
          {[1, 2, 3, 4].filter((y) => y > 1 || byYear.has(y)).map((y) => {
            const p = byYear.get(y);
            return (
              <span key={y} className={`py-chip ${p ? (p.done ? 'done' : 'planned') : ''}`} title={p?.name}>
                {y}학년 {p ? (p.done ? '✓' : '◐') : '–'}
                {p && <em>{p.name}</em>}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RequirementPanel({
  req,
  progress,
  semesters,
  onOpenMicrodegrees,
}: {
  req: Requirement;
  progress: Progress;
  semesters: Record<string, SemesterPlan>;
  onOpenMicrodegrees?: () => void;
}) {
  const { total } = progress;
  const sum = total.done + total.planned;
  const remaining = Math.max(0, total.min - sum);
  const emptyRegular = SEMESTERS.filter(
    (s) => !s.seasonal && (semesters[s.key]?.courses.length ?? 0) === 0 && semesters[s.key]?.status !== 'done',
  ).length;
  const missingRequired = progress.required.filter((r) => r.status === 'missing');

  return (
    <div className="panel-inner">
      <div className="panel-head">
        <h2>졸업요건</h2>
      </div>
      <div className="req-title">{req.name}</div>
      <TrackPicker req={req} onOpenMicrodegrees={onOpenMicrodegrees} />

      <div className="total-card">
        <div className="total-num">
          <b>{fmtCredits(sum)}</b>
          <span> / {total.min}학점</span>
        </div>
        <Bar min={total.min} done={total.done} planned={total.planned} />
        <div className="legend">
          <span>
            <i className="lg-done" /> 이수 완료 {fmtCredits(total.done)}
          </span>
          <span>
            <i className="lg-plan" /> 계획 {fmtCredits(total.planned)}
          </span>
        </div>
        {progress.gpa.gpa != null && (
          <div className="total-gpa">
            전체 평점 <b>{fmtGpa(progress.gpa.gpa)}</b> / 4.5{' '}
            <span className="muted">(이수 완료 학기 · {fmtCredits(progress.gpa.gpaCredits)}학점)</span>
          </div>
        )}
        <div className="total-hint">
          {remaining === 0 ? (
            <>계획대로라면 총 학점을 채워요 🎉</>
          ) : emptyRegular > 0 ? (
            <>
              {fmtCredits(remaining)}학점 남음 · 빈 정규학기 {emptyRegular}개 → 학기당 약{' '}
              <b>{Math.ceil(remaining / emptyRegular)}</b>학점
            </>
          ) : (
            <>{fmtCredits(remaining)}학점 남음 · 빈 학기가 없어요</>
          )}
        </div>
      </div>

      <section className="req-section">
        <h3>영역별</h3>
        {progress.categories
          .filter((c) => !c.parts)
          .map((c) =>
            c.areas ? (
              <AreaRow
                key={c.id}
                cat={c}
                rules={progress.areaRules.filter((r) => r.category === c.id)}
                hint={req.onePerSemester?.includes(c.id) ? SEM_HINT : undefined}
              />
            ) : c.perYear ? (
              <PerYearRow key={c.id} cat={c} />
            ) : (
              <Row
                key={c.id}
                name={c.name}
                min={c.min}
                done={c.done}
                planned={c.planned}
                hint={req.onePerSemester?.includes(c.id) ? SEM_HINT : undefined}
              />
            ),
          )}
        {progress.groups.map((g) => (
          <Row key={g.id} name={g.name} min={g.min} done={g.done} planned={g.planned} />
        ))}
        {progress.categories
          .filter((c) => c.parts)
          .map((c) => (
            <div key={c.id} className="req-free">
              <Row name={c.name} min={c.min} done={c.done} planned={c.planned} />
              <div className="req-parts">
                {c.parts!.map((p) => (
                  <span key={p.label}>
                    {p.label} <b>{fmtCredits(p.credits)}</b>
                  </span>
                ))}
              </div>
              {c.description && (
                <details className="req-desc">
                  <summary>{c.name}이란?</summary>
                  <ul>
                    {c.description.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ))}
        {progress.uncategorized > 0 && (
          <div className="req-note">요건 영역에 없는 과목 {fmtCredits(progress.uncategorized)}학점은 총 학점에만 반영돼요.</div>
        )}
        {progress.retakes > 0 && (
          <div className="req-note">같은 과목을 {progress.retakes}번 중복해서 담았어요. 학점은 한 번만 계산돼요.</div>
        )}
      </section>

      {progress.areaRules.some((r) => !r.category) && (
        <section className="req-section">
          <h3>영역 이수 조건</h3>
          <ul className="req-checklist">
            {progress.areaRules.filter((r) => !r.category).map((r) => {
              const status = r.done >= r.minCount ? 'done' : r.done + r.planned >= r.minCount ? 'planned' : 'missing';
              return (
                <li key={r.id} className={status}>
                  <span className="req-check">{statusMark(status)}</span>
                  <span className="req-check-name">{r.name}</span>
                  <span className="muted">
                    {r.done + r.planned}/{r.minCount}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {progress.required.length > 0 && (
        <section className="req-section">
          <h3>
            필수 과목{' '}
            <span className="muted">
              {progress.required.length - missingRequired.length}/{progress.required.length}
            </span>
          </h3>
          <ul className="req-checklist">
            {progress.required.map((r) => (
              <li key={r.code} className={r.status}>
                <span className="req-check">{statusMark(r.status)}</span>
                <span className="req-check-name">{r.name}</span>
                <span className="muted">{r.semKey ? findSemester(r.semKey).label : '미배정'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

    </div>
  );
}
