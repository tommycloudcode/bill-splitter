import React from 'react';

export default function ExpenseRow({
  expense,
  row,
  people,
  serviceChargeEnabled = true,
  discountEnabled = true,
  formatMoney,
  formatCharge,
  editingAmount,
  editingRatio,
  setEditingAmount,
  setEditingRatio,
  draggedExpense,
  dropTarget,
  onDragOver,
  onDrop,
  onDragStart,
  onDragEnd,
  updateExpense,
  finishAmountEdit,
  togglePersonOnExpense,
  finishRatioEdit,
  duplicateExpense,
  removeExpense,
}) {
  const isEditingAmount = editingAmount?.id === expense.id;
  const isDropTarget = dropTarget?.type === 'expense' && dropTarget.expenseId === expense.id;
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
        <select
          id={`payer-${expense.id}`}
          className="payer-select"
          value={expense.payer}
          onChange={(event) => updateExpense(expense.id, (current) => ({ ...current, payer: event.target.value }))}
        >
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </td>
      {people.map((person) => {
        const ratio = Number(expense.ratios?.[person.id]) || 0;
        const selectedCount = people.filter((item) => (Number(expense.ratios?.[item.id]) || 0) > 0).length;
        const isEditingRatio = editingRatio?.expenseId === expense.id
          && editingRatio.personId === person.id;
        return (
          <td className="split-cell" key={person.id}>
            <div className={`ratio-control ${ratio > 0 ? 'is-selected' : ''}`}>
              <input
                type="checkbox"
                checked={ratio > 0}
                disabled={ratio > 0 && selectedCount <= 1}
                aria-label={`Include ${person.name} in ${expense.name || 'expense'} split`}
                onChange={(event) => togglePersonOnExpense(expense, person.id, event.target.checked)}
              />
              <span className="editable-text-wrap ratio-number-wrap">
                <input
                  className="ratio-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={isEditingRatio ? editingRatio.value : ratio > 0 ? ratio : ''}
                  disabled={ratio <= 0 && !isEditingRatio}
                  aria-label={`${person.name} split ratio`}
                  title="Share ratio (1 means one equal share)"
                  onFocus={() => setEditingRatio({
                    expenseId: expense.id,
                    personId: person.id,
                    value: String(ratio),
                  })}
                  onChange={(event) => setEditingRatio((current) => (
                    current?.expenseId === expense.id && current.personId === person.id
                      ? { ...current, value: event.target.value }
                      : current
                  ))}
                  onBlur={() => finishRatioEdit(expense, person.id)}
                />
                {ratio > 0 && <span className="editable-pencil" aria-hidden="true">✎</span>}
              </span>
              <span className="share-amount">{ratio > 0 ? formatMoney(row.shares[person.id] || 0) : '—'}</span>
            </div>
          </td>
        );
      })}
      <td className="action-cell">
        <button
          className="icon-button duplicate-expense"
          type="button"
          aria-label={`Duplicate ${expense.name || 'expense'}`}
          title="Duplicate expense"
          onClick={() => duplicateExpense(expense.id)}
        >
          ⧉
        </button>
        <button
          className="icon-button remove-expense"
          type="button"
          aria-label={`Remove ${expense.name || 'expense'}`}
          title="Remove expense"
          onClick={() => removeExpense(expense.id)}
        >
          ×
        </button>
      </td>
    </tr>
  );
}
