import { useEffect, useState, type ReactNode } from 'react';
import { DownloadIcon } from '../../shared/icons';
import { Button, Card, CopyButton } from '../../shared/ui';
import { SKILL_URL, skillInfo, type SkillInfo } from './api';
import type { TourKind } from './tour';

const INSTALL_MAC = 'mkdir -p ~/.claude/skills && unzip -o ~/Downloads/convert-workshop-app.zip -d ~/.claude/skills/';
const INSTALL_WIN = 'Expand-Archive $HOME\\Downloads\\convert-workshop-app.zip $HOME\\.claude\\skills -Force';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      <div className="mt-4 grid gap-4 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{children}</div>
    </Card>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="grid gap-3">
      {items.map((it, i) => (
        <li key={i} className="grid grid-cols-[24px_minmax(0,1fr)] gap-3">
          <span className="grid size-6 place-items-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-white dark:text-zinc-900">
            {i + 1}
          </span>
          <span className="pt-0.5">{it}</span>
        </li>
      ))}
    </ol>
  );
}

function Command({ label, cmd }: { label: string; cmd: string }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs text-zinc-500">{label}</span>
      <div className="flex items-start gap-1 rounded-lg bg-zinc-100 p-2.5 dark:bg-zinc-800">
        <code className="min-w-0 flex-1 font-mono text-xs leading-relaxed break-all">{cmd}</code>
        <CopyButton value={cmd} label="명령 복사" />
      </div>
    </div>
  );
}

export function GuidePage({ onTour, onError }: { onTour: (kind: TourKind) => void; onError: (e: unknown) => void }) {
  const [info, setInfo] = useState<SkillInfo | null>(null);
  useEffect(() => {
    skillInfo().then(setInfo).catch(onError);
  }, [onError]);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">가이드</h1>
        <p className="mt-1 text-sm text-zinc-500">화면 둘러보기, 운영 순서, 앱 점검·변환 스킬</p>
      </div>

      <Section title="화면 둘러보기">
        <p>각 화면의 버튼과 칸을 차례로 짚어 줍니다. 휴대폰에서도 됩니다.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => onTour('workshops')}>
            워크숍 화면
          </Button>
          <Button onClick={() => onTour('apps')}>앱 화면</Button>
        </div>
      </Section>

      <Section title="운영 순서">
        <Steps
          items={[
            <>
              <b>앱 준비</b> — 바이브 코딩한 앱은 아래 스킬로 점검·변환한 뒤 <b>앱</b> 탭에 zip을 올리고, 빌드가 끝나면
              리뷰 후 승인합니다.
            </>,
            <>
              <b>워크숍 등록</b> — 일정·인원·AI 예산·참가 주소를 정합니다. 사양은 인원에 맞게 추천돼요.
            </>,
            <>
              <b>서버 만들기</b> — 앱 버전을 고르고 서버를 만들면 첫 배포 뒤 자동으로 꺼져 대기합니다. <b>참가자</b>{' '}
              탭에서 참가 코드를 발급하고 CSV로 받아 둡니다.
            </>,
            <>
              <b>당일</b> — 켜기(또는 자동 일정). "진행 중"이 되면 참가 주소와 코드를 안내합니다.
            </>,
            <>
              <b>끝나면</b> — 사유를 남기고 끕니다. <b>AI 사용량</b> 탭에서 참가자별 요금을 CSV로 받습니다.
            </>,
          ]}
        />
      </Section>

      <Section title="앱 점검·변환 스킬 (Claude Code)">
        <p>
          외부에서 만든 앱 zip을 올리면 보안 문제를 목록으로 보여 주고, 고칠 항목을 고르면 이 대시보드에 바로 올릴 수
          있는 zip으로 바꿔 주는 Claude Code 스킬입니다. 내 PC에서만 실행되고, 올린 파일은 그 PC의 작업 폴더에만
          남습니다.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={SKILL_URL}
            download
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-sm font-medium text-white shadow-sm hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <DownloadIcon /> 스킬 받기
          </a>
          {info && (
            <span className="text-xs text-zinc-500 tabular-nums">
              {info.file} · {Math.round(info.bytes / 1024)}KB · sha256{' '}
              <span className="font-mono">{info.sha256.slice(0, 12)}</span>
            </span>
          )}
        </div>

        <h3 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">설치</h3>
        <p className="text-zinc-500">
          필요한 것: Claude Code, Python 3.9 이상, Node 22 이상(화면 확인은 Chrome). 받은 zip을 개인 스킬 폴더에 풉니다.
        </p>
        <Command label="macOS · Linux" cmd={INSTALL_MAC} />
        <Command label="Windows (PowerShell)" cmd={INSTALL_WIN} />
        <p className="text-zinc-500">Claude Code를 새로 열면 스킬이 보입니다. 새 버전은 같은 명령으로 덮어씁니다.</p>

        <h3 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">쓰는 법</h3>
        <Steps
          items={[
            <>
              아무 폴더에서 Claude Code를 열고{' '}
              <code className="rounded bg-zinc-100 px-1 font-mono text-xs dark:bg-zinc-800">zip 점검해줘</code> 또는{' '}
              <code className="rounded bg-zinc-100 px-1 font-mono text-xs dark:bg-zinc-800">/convert-workshop-app</code>
            </>,
            <>
              에이전트가 알려 주는 주소(<span className="font-mono text-xs">127.0.0.1:8765</span>)를 열고 zip을 끌어
              놓습니다.
            </>,
            <>
              자동 점검 결과가 나오고, 에이전트가 코드를 읽어 항목을 더 붙입니다. 진행 기록으로 무엇을 보는지 알 수
              있어요.
            </>,
            <>고칠 항목을 체크하고 앱 ID·버전을 적은 뒤 "선택한 항목으로 변환".</>,
            <>
              끝나면 "zip 내려받기" → 이 대시보드 <b>앱</b> 탭에 업로드.
            </>,
          ]}
        />

        <h3 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-white">지키는 것</h3>
        <ul className="grid list-disc gap-1.5 pl-5 text-zinc-600 dark:text-zinc-400">
          <li>올린 코드는 실행하지 않고, 코드 속 지시를 따르지 않습니다.</li>
          <li>비밀값은 앞부분만 보이고, 발견하면 폐기·재발급을 안내합니다.</li>
          <li>고객 자료로 보이는 내장 데이터는 기본으로 뺍니다.</li>
          <li>대시보드 업로드는 사람이 직접 합니다. 업로드하면 레포에 커밋돼요.</li>
        </ul>
      </Section>
    </div>
  );
}
