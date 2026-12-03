import { useState, type FormEvent } from 'react';
import type { NewWorkshop } from './api';

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function CreateWorkshopForm(props: { onSubmit: (w: NewWorkshop) => Promise<void>; onCancel: () => void }) {
  const [f, setF] = useState(() => {
    const tomorrow = new Date(Date.now() + 86_400_000);
    tomorrow.setHours(9, 0, 0, 0);
    return {
      id: '',
      customer: '',
      title: '',
      startAt: local(tomorrow),
      endAt: local(new Date(tomorrow.getTime() + 9 * 3_600_000)),
      participantsPlanned: 20,
      budgetKrw: 400_000,
      plan: 'free',
      autoSchedule: false,
    };
  });
  const [error, setError] = useState('');
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await props.onSubmit({
        ...f,
        startAt: new Date(f.startAt).toISOString(),
        endAt: new Date(f.endAt).toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '등록하지 못했습니다.');
    }
  }

  return (
    <form className="card create" onSubmit={submit}>
      <h2>워크숍 등록</h2>
      <div className="grid">
        <label>
          워크숍 ID
          <input
            value={f.id}
            onChange={(e) => set('id', e.target.value)}
            placeholder="ws-garam-0115"
            pattern="ws-[a-z0-9-]{3,36}"
            required
          />
        </label>
        <label>
          고객사
          <input value={f.customer} onChange={(e) => set('customer', e.target.value)} maxLength={60} required />
        </label>
        <label>
          제목
          <input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={80} required />
        </label>
        <label>
          시작
          <input type="datetime-local" value={f.startAt} onChange={(e) => set('startAt', e.target.value)} required />
        </label>
        <label>
          종료
          <input type="datetime-local" value={f.endAt} onChange={(e) => set('endAt', e.target.value)} required />
        </label>
        <label>
          인원
          <input
            type="number"
            min={1}
            max={500}
            value={f.participantsPlanned}
            onChange={(e) => set('participantsPlanned', Number(e.target.value))}
          />
        </label>
        <label>
          AI 예산 (원)
          <input type="number" min={0} value={f.budgetKrw} onChange={(e) => set('budgetKrw', Number(e.target.value))} />
        </label>
        <label>
          서버 사양
          <select value={f.plan} onChange={(e) => set('plan', e.target.value)}>
            <option value="free">free (테스트)</option>
            <option value="starter">starter</option>
            <option value="standard">standard</option>
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={f.autoSchedule} onChange={(e) => set('autoSchedule', e.target.checked)} /> 자동
        일정 (시작 24시간 전 켜고, 종료 1시간 뒤 끔)
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="btn">등록</button>
        <button type="button" className="btn sub" onClick={props.onCancel}>
          취소
        </button>
      </div>
    </form>
  );
}
