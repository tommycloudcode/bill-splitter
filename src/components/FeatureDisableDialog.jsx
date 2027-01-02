import React, { useRef } from 'react';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';

export default function FeatureDisableDialog({ feature, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  useDialogFocusTrap(dialogRef, onCancel);
  const isServiceCharge = feature === 'serviceCharge';
  const featureName = isServiceCharge ? 'service charge' : 'discount';
  const titleId = 'disable-feature-title';
  const descriptionId = 'disable-feature-description';

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        className="add-person-dialog feature-disable-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <button className="dialog-close" type="button" aria-label="Close" onClick={onCancel}>×</button>
        <span className="dialog-kicker">LEDGER SETTINGS</span>
        <h2 id={titleId}>Disable {featureName}?</h2>
        <p id={descriptionId}>
          {isServiceCharge
            ? 'All group service charge rates will be reset to 0%, and row-level settings will be cleared.'
            : 'All group discount factors will be reset to 1.'}
          {' '}These settings will not be restored if you enable {featureName} again.
        </p>
        <div className="feature-disable-actions">
          <button className="button button-light" type="button" data-dialog-initial-focus onClick={onCancel}>Cancel</button>
          <button className="button button-danger" type="button" onClick={onConfirm}>
            Disable {featureName}
          </button>
        </div>
      </section>
    </div>
  );
}
