const pad = (n: number) => String(n).padStart(2, '0');
const WD = ['일', '월', '화', '수', '목', '금', '토'];

export const time = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const date = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
};

export const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${time(iso)}`;
};

/** 같은 날이면 "1월 15일 (수) 09:00–18:00", 여러 날이면 "1/15 09:00 – 1/16 18:00" */
export function range(start: string, end: string) {
  const a = new Date(start);
  const b = new Date(end);
  if (a.toDateString() === b.toDateString()) return `${date(start)} ${time(start)}–${time(end)}`;
  return `${stamp(start)} – ${stamp(end)}`;
}

export const won = (n: number, digits = 0) => `${n.toLocaleString('ko-KR', { maximumFractionDigits: digits })}원`;
export const num = (n: number) => n.toLocaleString('ko-KR');
