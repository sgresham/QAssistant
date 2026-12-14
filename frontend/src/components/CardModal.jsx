import React, { useEffect } from 'react';
import { FaTimes } from 'react-icons/fa';

function CardModal({ title, onClose, footer, children }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-overlay" onClick={onClose} role="presentation">
      <div
        className="modal-content portal-modal-content"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="portal-modal-header">
          <h2>{title}</h2>
          <button type="button" className="portal-modal-close" onClick={onClose} aria-label="Close">
            <FaTimes />
          </button>
        </div>
        <div className="portal-modal-body">{children}</div>
        {footer && <div className="portal-modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

export default CardModal;
