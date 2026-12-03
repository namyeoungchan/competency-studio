import type { AppStatus } from './api';

export const STAGES = ['검사', '레포 커밋', '빌드·스캔', '운영자 승인', '배포 가능'] as const;

/** 상태를 단계 표시로 바꾼다: 지나간 단계 수와 실패 여부. */
export function stage(status: AppStatus): { at: number; failed: boolean; label: string } {
  switch (status) {
    case 'CHECK_FAILED':
      return { at: 0, failed: true, label: '검사 실패' };
    case 'COMMITTED':
      return { at: 2, failed: false, label: '빌드 대기' };
    case 'BUILDING':
      return { at: 2, failed: false, label: '빌드·스캔 중' };
    case 'BUILD_FAILED':
      return { at: 2, failed: true, label: '빌드·스캔 실패' };
    case 'BUILT':
      return { at: 3, failed: false, label: '리뷰 대기' };
    case 'APPROVED':
      return { at: 4, failed: false, label: '배포 가능' };
    case 'REJECTED':
      return { at: 3, failed: true, label: '반려' };
  }
}

export const building = (s: AppStatus) => s === 'COMMITTED' || s === 'BUILDING';
