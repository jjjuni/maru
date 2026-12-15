import { useId, useState } from 'react';

// One-field form; onSubmit resolves to an error message, or nothing on success.
export function NameForm({ label, placeholder, hint, button, error: initialError, maxLength = 30, onSubmit }) {
  const id = useId();
  const [v, setV] = useState('');
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!v.trim() || busy) return;
    setBusy(true);
    const err = await onSubmit(v.trim());
    setBusy(false);
    setError(err);
  };
  return (
    <form className="name-form" onSubmit={submit}>
      <label htmlFor={id}>{label}</label>
      <input id={id} value={v} maxLength={maxLength} placeholder={placeholder} autoFocus autoComplete="off" onChange={(e) => setV(e.target.value)} />
      {hint && <p className="sub">{hint}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={!v.trim() || busy}>
        {button}
      </button>
    </form>
  );
}
