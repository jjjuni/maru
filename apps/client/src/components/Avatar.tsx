import type { PublicUser, Status } from '@maru/shared';

const DOT: Record<Status, string> = { online: 'bg-live', away: 'bg-away', offline: 'bg-offline' };

export function Avatar({ user, size, showStatus }: { user?: PublicUser; size: number; showStatus?: boolean }) {
  return (
    // Size and the person's color are per-user values, so they stay inline.
    <span
      className="relative flex flex-none items-center justify-center rounded-full font-semibold text-ink"
      style={{ width: size, height: size, background: user?.status === 'offline' ? 'var(--color-offline-avatar)' : user?.color, fontSize: size > 40 ? 16 : size > 30 ? 13 : 12 }}
    >
      {user?.name?.[0] ?? '?'}
      {showStatus && <span className={`absolute -right-px -bottom-px size-[11px] rounded-full border-2 border-page ${user && DOT[user.status]}`} />}
    </span>
  );
}
