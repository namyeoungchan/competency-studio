import type { AppVersion } from '../apps/api';
import { GatewayPanel } from '../gateway/GatewayPanel';
import type { Workshop, WorkshopEvent } from './api';
import { FLOW, STATUS, actions, nextAction } from './status';

const at = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function WorkshopDetail(props: {
  workshop: Workshop;
  events: WorkshopEvent[];
  apps: AppVersion[];
  busy: boolean;
  onAssignApp: (appVersionId: number) => void;
  onProvision: () => void;
  onStart: () => void;
  onStop: () => void;
  onAutoSchedule: (v: boolean) => void;
  onError: (e: unknown) => void;
}) {
  const w = props.workshop;
  const can = actions(w.status);
  const idx = FLOW.indexOf(w.status);
  return (
    <aside className="card detail" aria-label="워크숍 상세">
      <h2>{w.title}</h2>
      <div className="sub">
        {w.customer} ·{' '}
        <span className="status">
          <span className={`dot ${STATUS[w.status].tone}`} />
          {STATUS[w.status].label}
        </span>
      </div>
      <div className="timeline">
        {FLOW.map((s, i) => (
          <div key={s} className={i < idx ? 'done' : i === idx ? 'now' : ''}>
            {STATUS[s].label}
          </div>
        ))}
      </div>
      <dl className="info">
        <dt>기간</dt>
        <dd>
          {at(w.startAt)} ~ {at(w.endAt)}
        </dd>
        <dt>서버</dt>
        <dd>{w.renderServiceId ? `${w.renderServiceId} · ${w.plan}` : `아직 없음 · ${w.plan}`}</dd>
        <dt>주소</dt>
        <dd>
          {w.renderUrl ? (
            <a href={w.renderUrl} target="_blank" rel="noreferrer noopener">
              {w.renderUrl}
            </a>
          ) : (
            '—'
          )}
        </dd>
        <dt>앱</dt>
        <dd>
          <select
            value={w.appVersionId ?? ''}
            disabled={props.busy || w.status === 'OPEN' || w.status === 'STARTING' || w.status === 'PROVISIONING'}
            onChange={(e) => e.target.value && props.onAssignApp(Number(e.target.value))}
          >
            <option value="">기준 앱 (container-skeleton)</option>
            {props.apps
              .filter((a) => a.status === 'APPROVED')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.appId} v{a.version}
                </option>
              ))}
          </select>
        </dd>
        <dt>자동 일정</dt>
        <dd>
          <label className="check">
            <input type="checkbox" checked={w.autoSchedule} onChange={(e) => props.onAutoSchedule(e.target.checked)} />{' '}
            {nextAction(w)}
          </label>
        </dd>
      </dl>
      <div className="actions">
        {can.includes('provision') && (
          <button className="btn" disabled={props.busy} onClick={props.onProvision}>
            {w.renderServiceId ? '서버 다시 배포' : '서버 만들기'}
          </button>
        )}
        {can.includes('start') && (
          <button className="btn" disabled={props.busy} onClick={props.onStart}>
            지금 켜기
          </button>
        )}
        {can.includes('stop') && (
          <button className="btn danger" disabled={props.busy} onClick={props.onStop}>
            끄기
          </button>
        )}
      </div>
      <p className="note">
        켜기·끄기는 Render API resume·suspend를 부르고, 켠 뒤 health check를 통과해야 “진행 중”이 됩니다. 다른 워크숍
        서버에는 영향이 없습니다.
      </p>
      <GatewayPanel workshopId={w.id} onError={props.onError} />
      <h3>기록</h3>
      <ul className="log">
        {props.events.map((e) => (
          <li key={e.id}>
            <time>{at(e.at)}</time>
            {e.result}
            {e.reason ? ` (사유: ${e.reason})` : ''} <span className="sub">— {e.actor}</span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
