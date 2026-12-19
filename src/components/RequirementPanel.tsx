import type { Requirement, SemesterPlan } from '../types';
import type { Progress } from '../lib/progress';
import { SEMESTERS, findRequirement, findSemester } from '../data';
import { fmtCredits } from '../lib/time';
import { useStore } from '../store';
import { fmtGpa } from '../lib/grades';

/** 이수 형태 고르기 + 바뀐 학점 요약 */
function TrackPicker({ req }: { req: Requirement }) {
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
        {free != null && <> · 일반선택 자리 {free}</>}
      </div>
      {track.axEligible && ax && (
        <label className="toggle small">
          <input type="checkbox" checked={useAx} onChange={(e) => setUseAx(e.target.checked)} />
          <span>
            {ax.name} 과목으로 채우기 ({ax.count}과목 · {ax.credits}학점)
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

function Row({ name, min, done, planned }: { name: string; min: number; done: number; planned: number }) {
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
    </div>
  );
}

const statusMark = (s: 'done' | 'planned' | 'missing') => (s === 'done' ? '✓' : s === 'planned' ? '◐' : '○');

export function RequirementPanel({
  req,
  progress,
  semesters,
}: {
  req: Requirement;
  progress: Progress;
  semesters: Record<string, SemesterPlan>;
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
      <TrackPicker req={req} />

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
          .map((c) => (
            <Row key={c.id} name={c.name} min={c.min} done={c.done} planned={c.planned} />
          ))}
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

      {progress.areaRules.length > 0 && (
        <section className="req-section">
          <h3>영역 이수 조건</h3>
          <ul className="req-checklist">
            {progress.areaRules.map((r) => {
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

      {req.notes && req.notes.length > 0 && (
        <section className="req-section">
          {req.notes.map((n, i) => (
            <div key={i} className="req-note">
              ※ {n}
            </div>
          ))}
          {req.source && <div className="req-note">출처: {req.source}</div>}
        </section>
      )}
    </div>
  );
}
