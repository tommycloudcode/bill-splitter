import React, { useEffect, useRef } from 'react';

export default function DeleteAllDataDialog({ onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    cancelRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll('button:not([disabled])');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        className="add-person-dialog delete-all-data-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-all-data-title"
        aria-describedby="delete-all-data-description"
        ref={dialogRef}
      >
        <button className="dialog-close" type="button" aria-label="Close" onClick={onCancel}>×</button>
        <span className="dialog-kicker">LOCAL DATA</span>
        <h2 id="delete-all-data-title">Delete all data?</h2>
        <p id="delete-all-data-description">
          This removes all Split Ledger ledgers, profile preferences, and settings stored in this
          browser and resets the app to the example ledger. It cannot be undone. Copy or download
          anything you want to keep first. A Google Drive backup, if any, is not removed.
        </p>
        <div className="feature-disable-actions">
          <button className="button button-light" type="button" ref={cancelRef} onClick={onCancel}>Cancel</button>
          <button className="button button-danger" type="button" onClick={onConfirm}>Delete all data</button>
        </div>
      </section>
    </div>
  );
}
