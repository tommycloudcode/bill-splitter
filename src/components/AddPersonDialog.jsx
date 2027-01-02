import React, { useRef } from 'react';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';

export default function AddPersonDialog({ name, onNameChange, onClose, onSubmit }) {
  const dialogRef = useRef(null);
  useDialogFocusTrap(dialogRef, onClose);
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <form
        className="add-person-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Add a person"
        onSubmit={onSubmit}
      >
        <button className="dialog-close" type="button" aria-label="Close" onClick={onClose}>×</button>
        <span className="dialog-kicker">YOUR GROUP</span>
        <h2>Add a person</h2>
        <p>They’ll be available for new splits. Existing expenses won’t change.</p>
        <label htmlFor="new-person-name">Name</label>
        <input
          id="new-person-name"
          autoFocus
          maxLength={24}
          placeholder="e.g. Alex"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        <button className="button button-primary dialog-submit" type="submit" disabled={!name.trim()}>Add person</button>
      </form>
    </div>
  );
}
