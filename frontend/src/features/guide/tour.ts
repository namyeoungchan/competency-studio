import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';

export type TourKind = 'workshops' | 'apps';

type Step = { el: string; title: string; text: string };

const WORKSHOPS: Step[] = [
  { el: 'nav', title: '화면 전환', text: '워크숍 운영, 앱 등록·승인, 가이드(스킬 받기·사용법)를 오갑니다.' },
  {
    el: 'new',
    title: '새 워크숍',
    text: '제목·고객사·일정·인원·AI 예산·참가 주소·서버 사양을 정해 등록합니다. 인원에 맞는 사양을 추천해 줘요.',
  },
  {
    el: 'filters',
    title: '상태별 보기',
    text: '진행 중·전환 중·대기·종료로 거릅니다. 숫자는 그 상태의 워크숍 수예요.',
  },
  { el: 'search', title: '찾기', text: '제목·고객사·워크숍 ID로 찾습니다.' },
  {
    el: 'list',
    title: '워크숍 목록',
    text: '누르면 상세가 열립니다. 휴대폰에서는 전체 화면으로 열리고 "목록"으로 돌아와요.',
  },
  {
    el: 'switch',
    title: '서버 켜기·끄기',
    text: '켜면 1~2분 뒤 "진행 중"이 됩니다. 끌 때는 사유를 남기고, 참가자 화면이 바로 닫혀요.',
  },
  { el: 'detail', title: '워크숍 상세', text: '선택한 워크숍의 상태와 설정을 봅니다.' },
  {
    el: 'actions',
    title: '지금 할 수 있는 동작',
    text: '처음엔 "서버 만들기", 그다음 "켜기", 진행 중엔 "끄기". 앱이나 설정을 바꿨으면 "다시 배포".',
  },
  { el: 'progress', title: '진행 단계', text: '등록 → 서버 준비 → 대기 → 켜는 중 → 진행 중 → 종료.' },
  {
    el: 'tabs',
    title: '탭',
    text: '참가자: 참가 코드 발급·CSV. AI 사용량: 참가자·일차·기능별 요금과 예산. 기록: 누가 언제 무엇을 했는지.',
  },
  {
    el: 'address',
    title: '참가 주소',
    text: '"주소 이름 정하기"로 이름.psiassess.co.kr 주소를 붙입니다. 연결되면 복사해서 참가자에게 안내하세요.',
  },
  { el: 'app', title: '배포할 앱', text: '승인된 앱 버전만 고를 수 있어요. 바꾼 뒤 "다시 배포"해야 반영됩니다.' },
  { el: 'auto', title: '자동 일정', text: '켜 두면 시작 24시간 전에 서버를 켜고 종료 1시간 뒤에 끕니다.' },
  { el: 'plan', title: '서버 사양', text: '사양·동시 수용 인원·월 요금이에요. 예상 인원보다 작으면 경고가 떠요.' },
  { el: 'help', title: '다시 보기', text: '이 안내는 ? 버튼으로 언제든 다시 볼 수 있어요.' },
];

const APPS: Step[] = [
  { el: 'nav', title: '앱 화면', text: '워크숍에서 쓸 앱을 올리고 승인합니다.' },
  {
    el: 'upload',
    title: '앱 zip 올리기',
    text: 'moco.json과 Dockerfile이 든 zip을 끌어 놓거나 눌러서 고릅니다. 바이브 코딩한 앱은 가이드의 스킬로 먼저 바꾸세요.',
  },
  {
    el: 'app-list',
    title: '올린 버전',
    text: '버전마다 진행 상태가 보입니다. 같은 버전은 다시 올릴 수 없고 새 버전 번호로 올려요.',
  },
  { el: 'pipeline', title: '진행 순서', text: '검사 → 레포 커밋 → 빌드·취약점 스캔 → 운영자 승인 → 배포 가능.' },
  { el: 'review', title: '승인', text: '리뷰 항목을 모두 체크해야 승인됩니다. 반려하려면 메모가 필요해요.' },
  { el: 'help', title: '다시 보기', text: '? 버튼으로 언제든 다시 볼 수 있어요.' },
];

/** 화면에 실제로 보이는 요소만 짚는다 (휴대폰에서는 숨은 요소를 건너뜀). */
function shown(sel: string) {
  const el = document.querySelector(sel);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

export function startTour(kind: TourKind) {
  const steps = (kind === 'apps' ? APPS : WORKSHOPS)
    .map((s) => ({ sel: `[data-tour="${s.el}"]`, s }))
    .filter(({ sel }) => shown(sel))
    .map(({ sel, s }) => ({ element: sel, popover: { title: s.title, description: s.text } }));
  if (!steps.length) return;
  driver({
    steps,
    showProgress: true,
    progressText: '{{current}} / {{total}}',
    nextBtnText: '다음',
    prevBtnText: '이전',
    doneBtnText: '완료',
    popoverClass: 'moco-tour',
    allowClose: true,
    smoothScroll: true,
    stagePadding: 6,
    stageRadius: 12,
  }).drive();
}

const SEEN = 'moco.tour.v1';

/** 처음 들어온 운영자에게 한 번만 자동으로 보여 준다. 브라우저 저장소를 못 쓰면 건너뛴다. */
export function firstVisit() {
  try {
    if (localStorage.getItem(SEEN)) return false;
    localStorage.setItem(SEEN, '1');
    return true;
  } catch {
    return false;
  }
}
