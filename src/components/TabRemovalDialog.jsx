import React from 'react';

export default function TabRemovalDialog({ title, onCancel, onRemove }) {
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        className="add-person-dialog tab-removal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-tab-title"
        aria-describedby="remove-tab-description"
      >
        <button className="dialog-close" type="button" aria-label="Close" onClick={onCancel}>×</button>
        <span className="dialog-kicker">REMOVE LEDGER</span>
        <h2 id="remove-tab-title">Remove “{title}”?</h2>
        <p id="remove-tab-description">This tab and all of its ledger data will be removed. You can undo this action.</p>
        <div className="feature-disable-actions">
          <button className="button button-light" type="button" onClick={onCancel}>Cancel</button>
          <button className="button button-danger" type="button" onClick={onRemove}>Remove tab</button>
        </div>
      </section>
    </div>
  );
}
