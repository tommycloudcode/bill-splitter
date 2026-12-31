import React from 'react';
import { sanitizeChargeFormulaInput } from '../chargeFormula.js';
import {
  createFormulaTrace,
  formulaOperator,
  formulaResult,
  formulaTerm,
} from '../formula.js';
import { FormulaTarget } from './FormulaInspector.jsx';
import PersonDot from './PersonDot.jsx';

function plainNumber(value) {
  return String(Number(Number(value).toFixed(4)));
}

function formatDiscount(cents) {
  if (cents === 0) return '0.00';
  return cents < 0
    ? `(${(Math.abs(cents) / 100).toFixed(2)})`
    : (cents / 100).toFixed(2);
}

export default function ExpenseRow({
  expense,
  row,
  group,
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
  const ratioEntries = people.map((person) => ({
    person,
    ratio: Number(expense.ratios?.[person.id]) || 0,
  }));
  const includedEntries = ratioEntries.filter((entry) => entry.ratio > 0);
  const includedRatios = includedEntries.map((entry) => entry.ratio);
  const ratioTotal = includedRatios.reduce((sum, ratio) => sum + ratio, 0);
  const includedCount = includedRatios.length;
  const isCustomSplit = includedCount > 0
    && includedRatios.some((ratio) => ratio !== includedRatios[0]);
  const expenseName = expense.name?.trim() || 'expense';
  const amountExpression = typeof expense.amountExpression === 'string'
    ? expense.amountExpression.trim()
    : '';
  const chargeResultText = formatCharge(expense.amount);
  const payerPerson = people.find((person) => person.id === expense.payer);
  const splitPopoverId = `split-popover-${String(expense.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const groupId = expense.groupId ?? group?.id ?? '';
  const groupServicePercent = Number.isFinite(Number(group?.serviceChargePercent))
    ? Number(group.serviceChargePercent)
    : 0;
  const groupDiscountFactor = Number.isFinite(Number(group?.discountFactor))
    ? Number(group.discountFactor)
    : 1;
  const discountDelta = groupDiscountFactor - 1;
  const chargeText = formatCharge(expense.amount);
  const serviceChargeValue = formatCharge(row.serviceChargeCents / 100);
  const serviceChargeDisplay = row.serviceChargeCents === 0 ? '—' : serviceChargeValue;
  const totalValue = formatMoney(row.totalCents);
  const totalDisplay = row.totalCents === 0 ? '—' : totalValue;
  const discountValue = formatDiscount(row.discountCents);
  const discountDisplay = row.discountCents === 0 ? '—' : discountValue;
  const discountedValue = formatMoney(row.discountedCents);
  const discountedDisplay = row.discountedCents === 0 ? '—' : discountedValue;

  const serviceChargeTrace = createFormulaTrace({
    id: `serviceCharge:${expense.id}`,
    title: `${expenseName} · Service charge`,
    resultLabel: 'Serv Charge',
    resultValue: serviceChargeValue,
    expression: [
      formulaTerm('Charge', chargeText, [`charge:${expense.id}`]),
      formulaOperator('×'),
      formulaTerm('Service %', `${plainNumber(groupServicePercent)}%`, [`groupService:${groupId}`]),
      formulaOperator('='),
      formulaResult('Serv Charge', serviceChargeValue),
    ],
    note: expense.serviceChargeApplied === false
      ? 'Service charge is turned off for this item.'
      : '',
  });

  const totalTrace = createFormulaTrace({
    id: `total:${expense.id}`,
    title: `${expenseName} · Total before discount`,
    resultLabel: 'Total',
    resultValue: totalValue,
    expression: [
      formulaTerm('Charge', chargeText, [`charge:${expense.id}`]),
      formulaOperator('+'),
      formulaTerm('Serv Charge', serviceChargeValue, [`serviceCharge:${expense.id}`]),
      formulaOperator('='),
      formulaResult('Total', totalValue),
    ],
  });

  const discountTrace = createFormulaTrace({
    id: `discount:${expense.id}`,
    title: `${expenseName} · Discount`,
    resultLabel: 'Discount',
    resultValue: discountValue,
    expression: [
      formulaTerm('Total', totalValue, [`total:${expense.id}`]),
      formulaOperator('×'),
      formulaTerm(
        'Discount factor − 1',
        `${plainNumber(groupDiscountFactor)} − 1 = ${plainNumber(discountDelta)}`,
        [`groupDiscount:${groupId}`],
      ),
      formulaOperator('='),
      formulaResult('Discount', discountValue),
    ],
  });

  const discountedTrace = createFormulaTrace({
    id: `discounted:${expense.id}`,
    title: `${expenseName} · Discounted total`,
    resultLabel: 'Discounted',
    resultValue: discountedValue,
    expression: [
      formulaTerm('Total', totalValue, [`total:${expense.id}`]),
      formulaOperator('+'),
      formulaTerm('Discount', discountValue, [`discount:${expense.id}`]),
      formulaOperator('='),
      formulaResult('Discounted', discountedValue),
    ],
  });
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
      <td data-formula-cell={`charge:${expense.id}`}>
        <label className="sr-only" htmlFor={`amount-${expense.id}`}>Item charge</label>
        {isEditingAmount ? (
          <span className="editable-text-wrap charge-number-wrap">
            <input
              id={`amount-${expense.id}`}
              className="money-input charge-input"
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              autoFocus
              aria-label={`Charge or formula for ${expenseName}`}
              value={editingAmount.value}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                const value = sanitizeChargeFormulaInput(event.target.value);
                setEditingAmount((current) => current?.id === expense.id
                  ? { ...current, value }
                  : current);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              onBlur={() => finishAmountEdit(expense.id)}
            />
            <span className="editable-pencil" aria-hidden="true">✎</span>
          </span>
        ) : (
          <span className={`charge-view ${amountExpression ? 'has-formula' : ''}`}>
            {amountExpression && (
              <span className="charge-formula-text" title={amountExpression}>
                {amountExpression}
              </span>
            )}
            <button
              type="button"
              className="editable-text-wrap charge-display"
              aria-label={`Edit charge for ${expenseName}: ${chargeResultText}${amountExpression ? ` from formula ${amountExpression}` : ''}`}
              title={amountExpression
                ? `${amountExpression} = ${chargeResultText}`
                : 'Edit charge or enter a formula using + - * / and parentheses'}
              onClick={() => setEditingAmount({
                id: expense.id,
                value: amountExpression || String(expense.amount),
              })}
            >
              <span className="charge-result-text">{chargeResultText}</span>
              <span className="editable-pencil" aria-hidden="true">✎</span>
            </button>
          </span>
        )}
      </td>
      {serviceChargeEnabled && (
        <>
          <td data-formula-cell={`serviceCharge:${expense.id}`}>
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
              <FormulaTarget className="service-charge-value" trace={serviceChargeTrace}>
                {serviceChargeDisplay}
              </FormulaTarget>
            </div>
          </td>
          <td className="pre-discount-total-cell" data-formula-cell={`total:${expense.id}`}>
            <FormulaTarget trace={totalTrace}>{totalDisplay}</FormulaTarget>
          </td>
        </>
      )}
      {discountEnabled && (
        <>
          <td data-formula-cell={`discount:${expense.id}`}>
            <FormulaTarget className="discount-value" trace={discountTrace}>
              {discountDisplay}
            </FormulaTarget>
          </td>
          <td className="total-cell" data-formula-cell={`discounted:${expense.id}`}>
            <FormulaTarget trace={discountedTrace}>{discountedDisplay}</FormulaTarget>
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
        const ratioLabel = ratio > 0 ? plainNumber(ratio) : '';
        if (ratio <= 0) {
          return (
            <td className="split-cell" data-formula-cell={`share:${expense.id}:${person.id}`} key={person.id}>
              <span className="split-share is-excluded">—</span>
            </td>
          );
        }
        const shareValue = formatMoney(row.shares?.[person.id] || 0);
        const shareTrace = createFormulaTrace({
          id: `share:${expense.id}:${person.id}`,
          title: `${expenseName} · ${person.name}'s share`,
          resultLabel: `${person.name}'s share`,
          resultValue: shareValue,
          expression: [
            formulaTerm('Discounted', discountedValue, [`discounted:${expense.id}`]),
            formulaOperator('×'),
            formulaTerm('Ratio', ratioLabel, [`share:${expense.id}:${person.id}`]),
            formulaOperator('÷'),
            formulaTerm(
              'Ratio total',
              plainNumber(ratioTotal),
              includedEntries.map((entry) => `share:${expense.id}:${entry.person.id}`),
            ),
            formulaOperator('='),
            formulaResult('Share', shareValue),
          ],
          details: [{
            heading: `Split ratios for ${expenseName}`,
            rows: includedEntries.map((entry) => ({
              label: entry.person.name,
              meta: `ratio ${plainNumber(entry.ratio)}`,
              value: formatMoney(row.shares?.[entry.person.id] || 0),
              color: entry.person.color,
            })),
            totalLabel: 'Ratio total',
            totalValue: plainNumber(ratioTotal),
          }],
        });
        return (
          <td className="split-cell" data-formula-cell={`share:${expense.id}:${person.id}`} key={person.id}>
            <FormulaTarget className="split-share" trace={shareTrace}>
              {isCustomSplit && (
                <span
                  className="split-custom-badge"
                  role="img"
                  aria-label={`Custom split ratio ${ratioLabel}`}
                  title={`Custom split ratio: ${ratioLabel}`}
                >
                  {ratioLabel}
                </span>
              )}
              {shareValue}
            </FormulaTarget>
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
