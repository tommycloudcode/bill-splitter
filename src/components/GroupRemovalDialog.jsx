import React, { useRef } from 'react';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';

export default function GroupRemovalDialog({
  group,
  itemCount,
  targets,
  targetGroupId,
  onTargetChange,
  onCancel,
  onDelete,
  onMove,
}) {
  const dialogRef = useRef(null);
  useDialogFocusTrap(dialogRef, onCancel);
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onCancel();
    }}>
      <section
        className="add-person-dialog group-removal-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="remove-group-title"
        aria-describedby="remove-group-description"
      >
        <button className="dialog-close" type="button" aria-label="Close" onClick={onCancel}>×</button>
        <span className="dialog-kicker">REMOVE GROUP</span>
        <h2 id="remove-group-title">Remove "{group.name}"?</h2>
        <p id="remove-group-description">
          This group contains {itemCount} item{itemCount === 1 ? '' : 's'}.
          {targets.length
            ? ' Move them to another group or delete them permanently.'
            : ' There are no other groups to move them to, so deleting this group will delete its items.'}
        </p>
        {targets.length > 0 && (
          <>
            <label htmlFor="group-move-target">Move items to</label>
            <select
              id="group-move-target"
              className="group-move-select"
              autoFocus
              value={targetGroupId}
              onChange={(event) => onTargetChange(event.target.value)}
            >
              {targets.map((target) => (
                <option key={target.id} value={target.id}>{target.name}</option>
              ))}
            </select>
            <p className="group-move-note">Items will be appended after existing items in their original order.</p>
          </>
        )}
        <div className="group-removal-actions">
          <button className="button button-light" type="button" onClick={onCancel}>Cancel</button>
          <button className="button button-danger" type="button" onClick={onDelete}>
            Delete group and items
          </button>
          {targets.length > 0 && (
            <button className="button button-primary" type="button" onClick={onMove}>
              Move items
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
