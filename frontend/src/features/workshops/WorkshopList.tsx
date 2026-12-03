import type { Workshop } from './api';
import { STATUS, actions, nextAction } from './status';

const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: '2-digit', day: '2-digit' });

export function WorkshopList(props: {
  workshops: Workshop[];
  selected: string | null;
  busy: string | null;
  onSelect: (id: string) => void;
  onToggle: (w: Workshop) => void;
}) {
  if (!props.workshops.length) {
    return <p className="empty">아직 워크숍이 없습니다. 오른쪽 위 “워크숍 등록”으로 시작하세요.</p>;
  }
  return (
    <div className="tbl">
      <table>
        <thead>
          <tr>
            <th>워크숍</th>
            <th>상태</th>
            <th>서버</th>
            <th className="num">인원</th>
            <th className="num">AI 예산</th>
            <th>다음 자동 작업</th>
          </tr>
        </thead>
        <tbody>
          {props.workshops.map((w) => {
            const can = actions(w.status);
            const on = w.status === 'OPEN' || w.status === 'STARTING';
            const toggleable = (can.includes('start') || can.includes('stop')) && props.busy !== w.id;
            return (
              <tr
                key={w.id}
                className="ws"
                aria-selected={w.id === props.selected}
                tabIndex={0}
                onClick={() => props.onSelect(w.id)}
                onKeyDown={(e) => e.key === 'Enter' && props.onSelect(w.id)}
              >
                <td className="wcol">
                  <div className="title">{w.title}</div>
                  <div className="sub">
                    {w.customer} · {day(w.startAt)}~{day(w.endAt)} · {w.id}
                  </div>
                </td>
                <td>
                  <span className="status">
                    <span className={`dot ${STATUS[w.status].tone}`} />
                    {STATUS[w.status].label}
                  </span>
                </td>
                <td>
                  <div className="server">
                    <button
                      type="button"
                      className="switch"
                      role="switch"
                      aria-checked={on}
                      data-busy={props.busy === w.id || w.status === 'STARTING' || w.status === 'PROVISIONING'}
                      disabled={!toggleable}
                      aria-label={`${w.title} 서버 ${STATUS[w.status].server}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        props.onToggle(w);
                      }}
                    />
                    <span className="sub">{STATUS[w.status].server}</span>
                  </div>
                </td>
                <td className="num">{w.participantsPlanned}명</td>
                <td className="num">{won(w.budgetKrw)}</td>
                <td className="sub">{nextAction(w)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
