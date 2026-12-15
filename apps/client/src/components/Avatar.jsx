export function Avatar({ user, size, showStatus }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: user?.status === 'offline' ? '#E4DBCD' : user?.color, fontSize: size > 40 ? 16 : size > 30 ? 13 : 12 }}>
      {user?.name?.[0] ?? '?'}
      {showStatus && <span className={`st ${user.status}`} />}
    </span>
  );
}
