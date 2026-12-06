import { useState, type FormEvent } from 'react';
import { ApiError } from '../../shared/http';
import { Button, Field, inputClass } from '../../shared/ui';
import { login, type Me } from './api';

export function Logo() {
  return (
    <span className="grid size-7 place-items-center rounded-lg bg-zinc-900 text-[10px] font-bold text-white dark:bg-white dark:text-zinc-900">
      PSI
    </span>
  );
}

export function LoginPage({ onLogin }: { onLogin: (me: Me) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await login(email, password));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '로그인하지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_top,var(--color-zinc-200),transparent_60%)] px-4 dark:bg-[radial-gradient(ellipse_at_top,var(--color-zinc-800),transparent_60%)]">
      <form onSubmit={submit} className="grid w-full max-w-sm gap-6">
        <div className="grid justify-items-center gap-3 text-center">
          <Logo />
          <h1 className="text-xl font-semibold tracking-tight">PSI 워크숍 대시보드</h1>
        </div>
        <div className="grid gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-zinc-200 dark:bg-zinc-900 dark:ring-zinc-800">
          <Field label="이메일">
            <input
              type="email"
              autoComplete="username"
              className={inputClass}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="비밀번호">
            <input
              type="password"
              autoComplete="current-password"
              className={inputClass}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </Field>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button variant="primary" loading={busy} className="mt-1 h-10 w-full">
            로그인
          </Button>
        </div>
      </form>
    </main>
  );
}
