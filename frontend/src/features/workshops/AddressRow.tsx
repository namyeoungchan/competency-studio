import { useState } from 'react';
import { cx } from '../../shared/cx';
import { ExternalIcon } from '../../shared/icons';
import { Button, CopyButton, Spinner, inputClass } from '../../shared/ui';
import type { Workshop } from './api';

const NAME = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

function Link({ url }: { url: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1">
      <a
        href={url}
        target="_blank"
        rel="noreferrer noopener"
        className="inline-flex min-w-0 items-center gap-1 font-medium underline-offset-4 hover:underline"
      >
        <span className="truncate">{url.replace(/^https:\/\//, '')}</span>
        <ExternalIcon className="size-3.5 shrink-0 text-zinc-400" />
      </a>
      <CopyButton value={url} label="주소 복사" />
    </div>
  );
}

/** 참가 주소: <이름>.<기본 도메인>이 연결되면 그 주소를, 아니면 서버 기본 주소를 보여 주고 이름을 바꿀 수 있게 한다. */
export function AddressRow(p: {
  w: Workshop;
  baseDomain: string;
  busy: boolean;
  onSave: (name: string) => void;
  onRetry: () => void;
  onSaveZone: (zoneId: string) => void;
}) {
  const [zone, setZone] = useState('');
  const { w } = p;
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(w.subdomain ?? '');
  const live = w.status === 'OPEN' || w.status === 'STARTING';
  const custom = w.subdomain ? `https://${w.subdomain}.${p.baseDomain}` : null;
  const valid = name === '' || NAME.test(name);

  if (editing) {
    return (
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          p.onSave(name);
          setEditing(false);
        }}
      >
        <div className="flex items-center gap-1.5">
          <input
            className={cx(inputClass, 'h-9 py-0 font-mono')}
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
            placeholder="samsung-leader"
            aria-label="주소 이름"
            maxLength={40}
            autoFocus
          />
          <span className="shrink-0 text-zinc-500">.{p.baseDomain}</span>
        </div>
        {!valid && <p className="text-xs text-red-600">영소문자·숫자·하이픈 3~40자, 하이픈으로 시작·끝나지 않음</p>}
        <div className="flex gap-2">
          <Button size="sm" variant="primary" disabled={!valid || p.busy}>
            저장
          </Button>
          <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>
            취소
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="grid gap-1.5">
      {custom && w.domainStatus === 'VERIFIED' ? (
        <Link url={custom} />
      ) : w.renderUrl ? (
        <Link url={w.renderUrl} />
      ) : (
        <span className="text-zinc-400">서버를 만들면 생깁니다</span>
      )}
      {custom && w.domainStatus !== 'VERIFIED' && (
        <p className="flex items-center gap-1.5 text-xs">
          {w.domainStatus === 'PENDING' ? (
            <>
              <Spinner className="size-3 text-amber-500" />
              <span className="text-amber-700 dark:text-amber-400">
                {custom.replace('https://', '')} {w.domainNote ?? '연결 중'} · 보통 몇 분
              </span>
            </>
          ) : w.domainStatus === 'FAILED' ? (
            <span className="grid gap-2">
              <span className="text-red-600">{w.domainNote || '연결 실패'}</span>
              {w.domainNote?.startsWith('DNS 준비 안 됨') ? (
                <form
                  className="flex flex-wrap items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (zone.trim()) p.onSaveZone(zone.trim());
                  }}
                >
                  <input
                    className={cx(inputClass, 'h-8 w-44 py-0 font-mono text-xs')}
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    placeholder="Z0123456789ABC"
                    aria-label="Route 53 호스팅 영역 ID"
                  />
                  <Button size="sm" variant="primary" disabled={p.busy || !zone.trim()}>
                    Zone ID 저장
                  </Button>
                  <span className="w-full text-zinc-500">
                    Route 53 → 호스팅 영역 → {p.baseDomain}의 ID. 한 번 넣으면 기다리던 주소가 모두 자동으로 연결됩니다.
                  </span>
                </form>
              ) : (
                <Button size="sm" className="w-fit" disabled={p.busy} onClick={p.onRetry}>
                  다시 연결
                </Button>
              )}
            </span>
          ) : (
            <span className="text-zinc-500">{custom.replace('https://', '')} · 서버를 만들면 연결</span>
          )}
        </p>
      )}
      {!live && p.baseDomain && (
        <button
          type="button"
          className="w-fit cursor-pointer text-xs font-medium text-zinc-500 underline-offset-4 hover:text-zinc-900 hover:underline dark:hover:text-white"
          onClick={() => {
            setName(w.subdomain ?? '');
            setEditing(true);
          }}
        >
          {w.subdomain ? '주소 이름 바꾸기' : `주소 이름 정하기 (…${p.baseDomain})`}
        </button>
      )}
    </div>
  );
}
