import { STATUS } from '../lib/format.js';
import { Avatar } from './Avatar.jsx';
import { Logo } from './Logo.jsx';

export function TopBar({ me, children }) {
  return (
    <header className="top">
      <div className="brand">
        <Logo />
        <span>마루</span>
      </div>
      {children}
      <div className="profile" title={`${me.name} · ${STATUS[me.status]}`}>
        <Avatar user={me} size={38} showStatus />
      </div>
    </header>
  );
}
