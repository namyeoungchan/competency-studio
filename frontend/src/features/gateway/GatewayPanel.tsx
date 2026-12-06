import { useCallback, useEffect, useState } from 'react';
import { issueCodes, listCodes, usage, type ParticipantCode, type UsageGroup, type UsageSummary } from './api';
import { budgetState, krw } from './budget';

const GROUPS: { id: UsageGroup; label: string }[] = [
  { id: 'participant', label: '참가자' },
  { id: 'day', label: '일차' },
  { id: 'app', label: '앱' },
  { id: 'label', label: '기능' },
  { id: 'model', label: '모델' },
];

/** 워크숍 상세 아래: 참가 코드 발급과 AI 사용량·요금. 사용량은 게이트웨이가 호출마다 기록한 값이다. */
export function GatewayPanel({ workshopId, onError }: { workshopId: string; onError: (e: unknown) => void }) {
  const [codes, setCodes] = useState<ParticipantCode[]>([]);
  const [count, setCount] = useState(10);
  const [group, setGroup] = useState<UsageGroup>('participant');
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [c, s] = await Promise.all([listCodes(workshopId), usage(workshopId, group)]);
    setCodes(c);
    setSummary(s);
  }, [workshopId, group]);

  useEffect(() => {
    const tick = () => void load().catch(onError);
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [load, onError]);

  async function issue() {
    setBusy(true);
    try {
      await issueCodes(workshopId, count);
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  const seen = codes.filter((c) => c.firstSeenAt).length;
  const b = summary ? budgetState(summary.total.costKrw, summary.budgetKrw) : null;
  return (
    <>
      <h3>참가 코드</h3>
      <div className="codes">
        <span>
          {codes.length}개 발급 · {seen}명 접속
        </span>
        <input
          type="number"
          min={1}
          max={500}
          value={count}
          aria-label="발급할 개수"
          onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
        />
        <button className="btn" disabled={busy} onClick={() => void issue()}>
          발급
        </button>
        {codes.length > 0 && (
          <a className="btn ghost" href={`/api/workshops/${workshopId}/codes.csv`} download>
            CSV
          </a>
        )}
      </div>
      {codes.length > 0 && (
        <details className="codelist">
          <summary>코드 보기</summary>
          <p>
            {codes.map((c) => (
              <code key={c.code} className={c.firstSeenAt ? 'seen' : ''}>
                {c.code}
              </code>
            ))}
          </p>
        </details>
      )}
      <p className="note">참가자는 이름 대신 이 코드로만 구분됩니다. 코드와 실명의 대응표는 고객사가 보관합니다.</p>

      <h3>AI 사용량</h3>
      {summary && b && (
        <>
          <div className="budget">
            <strong>{krw(summary.total.costKrw)}원</strong>
            <span className="sub">
              / 예산 {summary.budgetKrw.toLocaleString('ko-KR')}원 · {Math.round(b.ratio * 100)}% · {b.label}
            </span>
            <div
              className="meter"
              role="meter"
              aria-label="AI 예산 사용률"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, Math.round(b.ratio * 100))}
            >
              <span className={b.tone} style={{ width: `${Math.min(100, b.ratio * 100)}%` }} />
            </div>
          </div>
          <div className="views small" role="group" aria-label="묶음">
            {GROUPS.map((g) => (
              <button key={g.id} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
                {g.label}
              </button>
            ))}
            <span className="spacer" />
            <a className="btn ghost" href={`/api/workshops/${workshopId}/usage.csv?group=${group}`} download>
              CSV
            </a>
          </div>
          {summary.rows.length ? (
            <table className="usage">
              <thead>
                <tr>
                  <th>{GROUPS.find((g) => g.id === group)?.label}</th>
                  <th className="num">호출</th>
                  <th className="num">입력</th>
                  <th className="num">출력</th>
                  <th className="num">요금(원)</th>
                </tr>
              </thead>
              <tbody>
                {[...summary.rows, summary.total].map((r, i) => (
                  <tr key={r.key + i} className={i === summary.rows.length ? 'total' : ''}>
                    <td>{r.key}</td>
                    <td className="num">{r.calls.toLocaleString('ko-KR')}</td>
                    <td className="num">
                      {(r.inputTokens + r.cacheReadTokens + r.cacheWriteTokens).toLocaleString('ko-KR')}
                    </td>
                    <td className="num">{r.outputTokens.toLocaleString('ko-KR')}</td>
                    <td className="num">{krw(r.costKrw)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="empty">아직 AI 호출이 없습니다.</p>
          )}
          <p className="note">
            요금 = 토큰 × 호출 시점 단가 × 환율. 외부 AI로 가는 텍스트는 게이트웨이에서 개인정보를 마스킹한 뒤 보내고,
            프롬프트·응답 원문은 저장하지 않습니다.
          </p>
        </>
      )}
    </>
  );
}
