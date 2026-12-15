import { useId, useState } from 'react';
import { FIELD, LABEL, PRIMARY, SUB } from './ui.js';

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
    <form className="flex w-full flex-col gap-2" onSubmit={submit}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input id={id} className={FIELD} value={v} maxLength={maxLength} placeholder={placeholder} autoFocus autoComplete="off" onChange={(e) => setV(e.target.value)} />
      {hint && <p className={SUB}>{hint}</p>}
      {error && (
        <p className="text-[13px] text-danger" role="alert">
          {error}
        </p>
      )}
      <button className={`mt-1.5 w-full ${PRIMARY}`} disabled={!v.trim() || busy}>
        {button}
      </button>
    </form>
  );
}
