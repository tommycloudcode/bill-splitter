import React from 'react';
import PersonDot from './PersonDot.jsx';

export default function ExpenseRow({
  expense,
  row,
  people,
  serviceChargeEnabled = true,
  discountEnabled = true,
  formatMoney,
  formatCharge,
  editingAmount,
  setEditingAmount,
  splitExpenseId,
  onToggleSplitEditor,
  onSplitEveryoneEqually,
  draggedExpense,
  dropTarget,
  onDragOver,
  onDrop,
  onDragStart,
  onDragEnd,
  updateExpense,
  finishAmountEdit,
  duplicateExpense,
  removeExpense,
}) {
  const isEditingAmount = editingAmount?.id === expense.id;
  const isDropTarget = dropTarget?.type === 'expense' && dropTarget.expenseId === expense.id;
  const isSplitOpen = splitExpenseId === expense.id;
  const includedRatios = people
    .map((person) => Number(expense.ratios?.[person.id]) || 0)
    .filter((ratio) => ratio > 0);
  const includedCount = includedRatios.length;
  const isCustomSplit = includedCount > 0
    && includedRatios.some((ratio) => ratio !== includedRatios[0]);
  const expenseName = expense.name?.trim() || 'expense';
  const payerPerson = people.find((person) => person.id === expense.payer);
  const splitPopoverId = `split-popover-${String(expense.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  return (
    <tr
      className={`expense-row ${isDropTarget ? `drop-${dropTarget.position}` : ''} ${draggedExpense === expense.id ? 'is-dragging' : ''}`}
      onDragOver={(event) => onDragOver(event, expense)}
      onDrop={(event) => onDrop(event, expense)}
    >
      <td className="item-cell">
        <button
          className="expense-drag-handle"
          type="button"
          draggable
          aria-label={`Drag ${expense.name || 'expense'} to reorder or move between groups`}
          title="Drop above or below a row to place the item there, or on a group heading to append it"
          onDragStart={(event) => onDragStart(event, expense)}
          onDragEnd={onDragEnd}
        >
          <span className="drag-grip" aria-hidden="true">⠿</span>
        </button>
        <span className="editable-text-wrap item-name-text-wrap">
          <input
            className="text-input item-input"
            aria-label="Expense name"
            placeholder="Expense name"
            value={expense.name}
            onChange={(event) => updateExpense(
              expense.id,
              (current) => ({ ...current, name: event.target.value }),
              `expense-name:${expense.id}`,
            )}
          />
          <span className="editable-pencil" aria-hidden="true">✎</span>
        </span>
      </td>
      <td>
        <label className="sr-only" htmlFor={`amount-${expense.id}`}>Item charge</label>
        <span className="editable-text-wrap charge-number-wrap">
          <input
            id={`amount-${expense.id}`}
            className="money-input charge-input"
            type="text"
            inputMode={isEditingAmount ? 'decimal' : 'none'}
            readOnly={!isEditingAmount}
            value={isEditingAmount ? editingAmount.value : formatCharge(expense.amount)}
            onFocus={(event) => {
              setEditingAmount({ id: expense.id, value: String(expense.amount) });
              event.currentTarget.select();
            }}
            onChange={(event) => setEditingAmount((current) => current?.id === expense.id
              ? { ...current, value: event.target.value }
              : current)}
            onBlur={() => finishAmountEdit(expense.id)}
          />
          <span className="editable-pencil" aria-hidden="true">✎</span>
        </span>
      </td>
      {serviceChargeEnabled && (
        <>
          <td>
            <div className="service-charge-control">
              <input
                className="service-charge-toggle"
                type="checkbox"
                checked={expense.serviceChargeApplied !== false}
                aria-label={`Apply service charge to ${expense.name || 'expense'}`}
                onChange={(event) => updateExpense(
                  expense.id,
                  (current) => ({ ...current, serviceChargeApplied: event.target.checked }),
                  `service-charge:${expense.id}`,
                )}
              />
              <span className="service-charge-value">
                {row.serviceChargeCents === 0 ? '—' : formatCharge(row.serviceChargeCents / 100)}
              </span>
            </div>
          </td>
          <td className="pre-discount-total-cell">
            {row.totalCents === 0 ? '—' : formatMoney(row.totalCents)}
          </td>
        </>
      )}
      {discountEnabled && (
        <>
          <td>
            <span className="discount-value">
              {row.discountCents === 0
                ? '—'
                : row.discountCents < 0
                  ? `(${(Math.abs(row.discountCents) / 100).toFixed(2)})`
                  : (row.discountCents / 100).toFixed(2)}
            </span>
          </td>
          <td className="total-cell">
            {row.discountedCents === 0 ? '—' : formatMoney(row.discountedCents)}
          </td>
        </>
      )}
      <td className="payer-cell">
        <label className="sr-only" htmlFor={`payer-${expense.id}`}>Paid by</label>
        <span className="payer-control">
          {payerPerson && <PersonDot color={payerPerson.color} />}
          <select
            id={`payer-${expense.id}`}
            className="payer-select"
            value={expense.payer}
            onChange={(event) => updateExpense(expense.id, (current) => ({ ...current, payer: event.target.value }))}
          >
            {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </span>
      </td>
      {people.map((person) => {
        const ratio = Number(expense.ratios?.[person.id]) || 0;
        const ratioLabel = ratio > 0 ? String(ratio) : '';
        return (
          <td className="split-cell" key={person.id}>
            <span className={`split-share ${ratio > 0 ? '' : 'is-excluded'}`}>
              {ratio > 0 && isCustomSplit && (
                <span
                  className="split-custom-badge"
                  role="img"
                  aria-label={`Custom split ratio ${ratioLabel}`}
                  title={`Custom split ratio: ${ratioLabel}`}
                >
                  {ratioLabel}
                </span>
              )}
              {ratio > 0 ? formatMoney(row.shares?.[person.id] || 0) : '—'}
            </span>
          </td>
        );
      })}
      <td className="action-cell">
        <div className="row-actions">
          <span className="split-button">
            <button
              className="split-button-default"
              type="button"
              aria-label={`Split ${expenseName} equally among everyone`}
              title="Include everyone and split equally"
              onClick={() => onSplitEveryoneEqually(expense)}
            >
              Split
            </button>
            <button
              className={`split-button-menu ${isSplitOpen ? 'is-open' : ''}`}
              type="button"
              data-split-trigger={expense.id}
              aria-haspopup="dialog"
              aria-expanded={isSplitOpen}
              aria-controls={isSplitOpen ? splitPopoverId : undefined}
              aria-label={`Custom split options for ${expenseName}, ${includedCount} of ${people.length} ${people.length === 1 ? 'person' : 'people'} included`}
              title="Custom split ratios"
              onClick={(event) => onToggleSplitEditor(expense.id, event.currentTarget)}
            >
              ▾
            </button>
          </span>
          <button
            className="icon-button duplicate-expense"
            type="button"
            aria-label={`Duplicate ${expenseName}`}
            title="Duplicate expense"
            onClick={() => duplicateExpense(expense.id)}
          >
            ⧉
          </button>
          <button
            className="icon-button remove-expense"
            type="button"
            aria-label={`Remove ${expenseName}`}
            title="Remove expense"
            onClick={() => removeExpense(expense.id)}
          >
            ×
          </button>
        </div>
      </td>
    </tr>
  );
}
