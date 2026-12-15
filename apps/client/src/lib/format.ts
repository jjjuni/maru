export const MAX_FILE = 10 * 1024 * 1024;

import type { Maru, Status } from '@maru/shared';

export const STATUS: Record<Status, string> = { online: '온라인', away: '자리 비움', offline: '오프라인' };

export const fmtDay = (t: number) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

export const fmtTime = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

export const fmtSize = (n: number) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export const inviteLink = (maru: Maru) => `${location.origin}/?invite=${maru.invite}`;

// Accepts a full invite link or just the code.
export const inviteCode = (v: string) => {
  try {
    return new URL(v).searchParams.get('invite') ?? v;
  } catch {
    return v;
  }
};
