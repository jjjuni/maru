import type { ReactNode } from 'react';
import type { PublicUser } from '@maru/shared';
import { STATUS } from '../lib/format.ts';
import { Avatar } from './Avatar.tsx';
import { Logo } from './Logo.tsx';

export function TopBar({ me, children }: { me: PublicUser; children?: ReactNode }) {
  return (
    <header className="flex min-h-16 items-center gap-4 border-b border-line-2 px-5 py-2.5">
      <div className="flex items-center gap-2.5 text-xl font-bold tracking-[-0.02em]">
        <Logo />
        <span>마루</span>
      </div>
      {children}
      <div className="ml-auto" title={`${me.name} · ${STATUS[me.status]}`}>
        <Avatar user={me} size={38} showStatus />
      </div>
    </header>
  );
}
