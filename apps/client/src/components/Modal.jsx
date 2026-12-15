import { useEffect, useRef } from 'react';
import { Icon } from './Icon.jsx';

export function Modal({ title, onClose, children }) {
  const ref = useRef();
  useEffect(() => ref.current.showModal(), []);
  return (
    // Native <dialog>: focus trap and Esc come for free; clicking the backdrop closes it.
    <dialog ref={ref} className="modal" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="mini" aria-label="닫기" onClick={() => ref.current.close()}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
