export const MAX_FILE = 10 * 1024 * 1024;

export const STATUS = { online: '온라인', away: '자리 비움', offline: '오프라인' };

export const fmtDay = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

export const fmtTime = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

export const fmtSize = (n) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export const inviteLink = (maru) => `${location.origin}/?invite=${maru.invite}`;

// Accepts a full invite link or just the code.
export const inviteCode = (v) => {
  try {
    return new URL(v).searchParams.get('invite') ?? v;
  } catch {
    return v;
  }
};
