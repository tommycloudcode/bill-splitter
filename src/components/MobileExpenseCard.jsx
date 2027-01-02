import React, { useEffect, useRef, useState } from 'react';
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

export default function MobileExpenseCard({
  expense,
  row,
  group,
  groups,
  people,
  index,
  groupExpenseCount,
  serviceChargeEnabled,
  discountEnabled,
  formatMoney,
  formatCharge,
  editingAmount,
  setEditingAmount,
  finishAmountEdit,
  splitExpenseId,
  onToggleSplitEditor,
  onSplitEveryoneEqually,
  updateExpense,
  duplicateExpense,
  removeExpense,
  onMoveExpenseUp,
  onMoveExpenseDown,
  onMoveExpenseToGroup,
}) {
  const chargeInputRef = useRef(null);
  const cardRef = useRef(null);
  const restoreFocusRef = useRef(false);
  const operatorPressRef = useRef(false);
  const operatorPressTimerRef = useRef(null);
  const [expanded, setExpanded] = useState(() => !expense.name?.trim());
  const isEditingAmount = editingAmount?.id === expense.id;
  const isSplitOpen = splitExpenseId === expense.id;
  const hasName = Boolean(expense.name?.trim());
  const showExpanded = expanded || !hasName || isEditingAmount || isSplitOpen;

  useEffect(() => {
    if (!restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    const selector = showExpanded ? '.mobile-card-collapse' : '.mobile-expense-compact';
    cardRef.current?.querySelector(selector)?.focus();
  }, [showExpanded]);

  useEffect(() => () => window.clearTimeout(operatorPressTimerRef.current), []);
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

  function buildShareTrace(person, ratio, ratioTotalValue, shareValue) {
    return createFormulaTrace({
      id: `share:${expense.id}:${person.id}`,
      title: `${expenseName} · ${person.name}'s share`,
      resultLabel: `${person.name}'s share`,
      resultValue: shareValue,
      expression: [
        formulaTerm('Discounted', discountedValue, [`discounted:${expense.id}`]),
        formulaOperator('×'),
        formulaTerm('Ratio', plainNumber(ratio), [`share:${expense.id}:${person.id}`]),
        formulaOperator('÷'),
        formulaTerm(
          'Ratio total',
          plainNumber(ratioTotalValue),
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
        totalValue: plainNumber(ratioTotalValue),
      }],
    });
  }

  function closeMenu(event) {
    event.currentTarget.closest('details')?.removeAttribute('open');
  }

  function markOperatorPress() {
    operatorPressRef.current = true;
    window.clearTimeout(operatorPressTimerRef.current);
    operatorPressTimerRef.current = window.setTimeout(() => {
      operatorPressRef.current = false;
    }, 2000);
  }

  function clearOperatorPress() {
    operatorPressRef.current = false;
    window.clearTimeout(operatorPressTimerRef.current);
  }

  function insertChargeToken(token) {
    const current = editingAmount;
    if (!current || current.id !== expense.id) return;
    const input = chargeInputRef.current;
    let start = input?.selectionStart ?? current.value.length;
    let end = input?.selectionEnd ?? start;
    // A newly focused charge input selects its whole value for easy replacement;
    // tapping an operator should append to the formula instead of replacing it.
    if (start === 0 && end === current.value.length && current.value.length > 0) {
      start = current.value.length;
      end = start;
    }
    const nextValue = `${current.value.slice(0, start)}${token}${current.value.slice(end)}`;
    setEditingAmount({ ...current, value: nextValue });
    requestAnimationFrame(() => {
      const nextInput = chargeInputRef.current;
      if (!nextInput) return;
      nextInput.focus();
      const cursor = start + token.length;
      nextInput.setSelectionRange(cursor, cursor);
    });
  }

  const canMoveUp = index > 0;
  const canMoveDown = index < groupExpenseCount - 1;
  const compactSplitMode = includedCount === 0
    ? 'No split'
    : includedCount === 1
      ? `Only ${includedEntries[0].person.name}`
      : isCustomSplit
        ? 'Custom split'
        : 'Equal split';

  if (!showExpanded) {
    return (
      <article className="mobile-expense-card is-collapsed" data-expense-id={expense.id} ref={cardRef}>
        <button
          type="button"
          className="mobile-expense-compact"
          aria-expanded="false"
          aria-label={`Expand expense ${expenseName}, net ${formatMoney(row.discountedCents)}`}
          onClick={() => {
            restoreFocusRef.current = true;
            setExpanded(true);
          }}
        >
          <span className="mobile-compact-main">
            <span className="mobile-compact-title">{expense.name?.trim() || 'Untitled item'}</span>
            {amountExpression && (
              <span className="mobile-compact-formula" title={amountExpression}>
                {amountExpression}
              </span>
            )}
            <span className="mobile-compact-meta">
              {payerPerson && <PersonDot color={payerPerson.color} />}
              <span>{payerPerson?.name || 'Unknown'} paid</span>
              <span aria-hidden="true">·</span>
              <span>{compactSplitMode}</span>
            </span>
            <span className="mobile-compact-shares" aria-label="Split shares">
              {ratioEntries.map(({ person, ratio }) => {
                const included = ratio > 0;
                const shareValue = formatMoney(row.shares?.[person.id] || 0);
                return (
                  <span
                    className={`mobile-compact-share ${included ? '' : 'is-excluded'}`}
                    key={person.id}
                  >
                    <PersonDot color={person.color} />
                    <span className="mobile-compact-share-name">{person.name}</span>
                    {included && isCustomSplit && (
                      <span className="mobile-compact-ratio">×{plainNumber(ratio)}</span>
                    )}
                    <strong>{included ? shareValue : '—'}</strong>
                  </span>
                );
              })}
            </span>
          </span>
          <span className="mobile-compact-right">
            <span className="mobile-compact-amount-row">
              <span className="mobile-compact-amount">{chargeResultText}</span>
              <span className="mobile-compact-chevron" aria-hidden="true">⌄</span>
            </span>
            {(serviceChargeEnabled || discountEnabled) && (
              <span className="mobile-compact-metrics">
                {serviceChargeEnabled && (
                  <span className="mobile-compact-metric">
                    <span>Service</span>
                    <strong>{serviceChargeDisplay}</strong>
                  </span>
                )}
                {discountEnabled && (
                  <span className="mobile-compact-metric">
                    <span>Discount</span>
                    <strong>{discountDisplay}</strong>
                  </span>
                )}
                <span className="mobile-compact-metric is-net">
                  <span>Net</span>
                  <strong>{discountedDisplay}</strong>
                </span>
              </span>
            )}
          </span>
        </button>
      </article>
    );
  }

  return (
    <article className="mobile-expense-card is-expanded" data-expense-id={expense.id} ref={cardRef}>
      <div className="mobile-expense-head">
        {hasName && (
          <button
            type="button"
            className="mobile-card-collapse"
            aria-expanded="true"
            aria-label={`Collapse expense ${expenseName}`}
            onClick={() => {
              restoreFocusRef.current = true;
              setExpanded(false);
            }}
          >
            ⌃
          </button>
        )}
        <label className="mobile-item-name-wrap">
          <span className="sr-only">Expense name</span>
          <input
            className="mobile-item-name-input"
            aria-label="Expense name"
            placeholder="Expense name"
            value={expense.name}
            onChange={(event) => updateExpense(
              expense.id,
              (current) => ({ ...current, name: event.target.value }),
              `expense-name:${expense.id}`,
            )}
          />
        </label>
        <details className="mobile-card-menu">
          <summary className="mobile-card-menu-trigger" aria-label={`More actions for ${expenseName}`}>
            ⋯
          </summary>
          <div className="mobile-card-menu-panel">
            <button
              type="button"
              onClick={(event) => {
                closeMenu(event);
                duplicateExpense(expense.id);
              }}
            >
              Duplicate
            </button>
            <button
              type="button"
              disabled={!canMoveUp}
              onClick={(event) => {
                closeMenu(event);
                onMoveExpenseUp(expense.id);
              }}
            >
              Move up
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onClick={(event) => {
                closeMenu(event);
                onMoveExpenseDown(expense.id);
              }}
            >
              Move down
            </button>
            {groups.length > 1 && (
              <label className="mobile-move-group-label">
                <span>Move to group</span>
                <select
                  aria-label={`Move ${expenseName} to group`}
                  value={expense.groupId}
                  onChange={(event) => {
                    const groupIdValue = event.target.value;
                    closeMenu(event);
                    onMoveExpenseToGroup(expense.id, groupIdValue);
                  }}
                >
                  {groups.map((item) => (
                    <option key={item.id} value={item.id}>{item.name || 'Untitled group'}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              className="is-danger"
              type="button"
              onClick={(event) => {
                closeMenu(event);
                removeExpense(expense.id);
              }}
            >
              Remove
            </button>
          </div>
        </details>
      </div>

      <div className="mobile-expense-charge" data-formula-cell={`charge:${expense.id}`}>
        {isEditingAmount ? (
          <div className="mobile-charge-editor">
            <input
              ref={chargeInputRef}
              id={`mobile-amount-${expense.id}`}
              className="mobile-charge-input"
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
                setEditingAmount((current) => (current?.id === expense.id
                  ? { ...current, value }
                  : current));
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              onBlur={(event) => {
                if (operatorPressRef.current) return;
                const nextTarget = event.relatedTarget;
                if (nextTarget instanceof Element && nextTarget.closest('.mobile-operator-row')) return;
                finishAmountEdit(expense.id);
              }}
            />
            <div className="mobile-operator-row" role="toolbar" aria-label="Formula operators">
              {[
                { token: '+', label: 'Add' },
                { token: '-', label: 'Subtract', display: '−' },
                { token: '*', label: 'Multiply', display: '×' },
                { token: '/', label: 'Divide', display: '÷' },
                { token: '(', label: 'Open parenthesis' },
                { token: ')', label: 'Close parenthesis' },
              ].map((item) => (
                <button
                  key={item.token}
                  type="button"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    markOperatorPress();
                  }}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    markOperatorPress();
                  }}
                  onTouchStart={markOperatorPress}
                  onPointerCancel={clearOperatorPress}
                  onTouchCancel={clearOperatorPress}
                  onClick={() => {
                    clearOperatorPress();
                    insertChargeToken(item.token);
                  }}
                  aria-label={item.label}
                >
                  {item.display || item.token}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="mobile-charge-display"
            aria-label={`Edit charge for ${expenseName}: ${chargeResultText}${amountExpression ? ` from formula ${amountExpression}` : ''}`}
            onClick={() => setEditingAmount({
              id: expense.id,
              value: amountExpression || String(expense.amount),
            })}
          >
            {amountExpression && (
              <span className="mobile-charge-formula" title={amountExpression}>
                {amountExpression}
              </span>
            )}
            <span className="mobile-charge-result">{chargeResultText}</span>
          </button>
        )}
      </div>

      <div className="mobile-expense-controls">
        <label className="mobile-payer-field">
          <span className="mobile-field-label">Paid by</span>
          <span className="payer-control">
            {payerPerson && <PersonDot color={payerPerson.color} />}
            <select
              className="payer-select"
              aria-label={`Paid by for ${expenseName}`}
              value={expense.payer}
              onChange={(event) => updateExpense(
                expense.id,
                (current) => ({ ...current, payer: event.target.value }),
              )}
            >
              {people.map((person) => (
                <option key={person.id} value={person.id}>{person.name}</option>
              ))}
            </select>
          </span>
        </label>
        <span className="split-button mobile-split-button">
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
            aria-label={`Custom split options for ${expenseName}, ${includedCount} of ${people.length} ${people.length === 1 ? 'person' : 'people'} included`}
            title="Custom split ratios"
            onClick={(event) => onToggleSplitEditor(expense.id, event.currentTarget)}
          >
            ▾
          </button>
        </span>
      </div>

      <div className="mobile-split-list">
        <div className="mobile-split-heading">
          <span>Shares</span>
          {isCustomSplit && <span className="mobile-split-custom-note">Custom ratios</span>}
        </div>
        {ratioEntries.map(({ person, ratio }) => {
          const included = ratio > 0;
          const shareValue = formatMoney(row.shares?.[person.id] || 0);
          return (
            <div
              className={`mobile-split-row ${included ? '' : 'is-excluded'}`}
              data-formula-cell={`share:${expense.id}:${person.id}`}
              key={person.id}
            >
              <span className="mobile-split-person">
                <PersonDot color={person.color} />
                <span>{person.name}</span>
                {included && isCustomSplit && (
                  <span className="mobile-ratio-badge">{plainNumber(ratio)}</span>
                )}
              </span>
              {included ? (
                <FormulaTarget
                  className="mobile-split-share"
                  trace={buildShareTrace(person, ratio, ratioTotal, shareValue)}
                >
                  {shareValue}
                </FormulaTarget>
              ) : (
                <span className="mobile-split-share is-excluded">—</span>
              )}
            </div>
          );
        })}
      </div>

      {(serviceChargeEnabled || discountEnabled) && (
        <details className="mobile-expense-details">
          <summary>Calculation details</summary>
          <div className="mobile-detail-grid">
            {serviceChargeEnabled && (
              <>
                <div
                  className="mobile-detail-row mobile-service-detail"
                  data-formula-cell={`serviceCharge:${expense.id}`}
                >
                  <label className="mobile-service-toggle">
                    <input
                      type="checkbox"
                      checked={expense.serviceChargeApplied !== false}
                      aria-label={`Apply service charge to ${expenseName}`}
                      onChange={(event) => updateExpense(
                        expense.id,
                        (current) => ({ ...current, serviceChargeApplied: event.target.checked }),
                        `service-charge:${expense.id}`,
                      )}
                    />
                    <span>Service charge</span>
                  </label>
                  <FormulaTarget trace={serviceChargeTrace}>
                    {serviceChargeDisplay}
                  </FormulaTarget>
                </div>
                <div
                  className="mobile-detail-row"
                  data-formula-cell={`total:${expense.id}`}
                >
                  <span>Total</span>
                  <FormulaTarget trace={totalTrace}>{totalDisplay}</FormulaTarget>
                </div>
              </>
            )}
            {discountEnabled && (
              <>
                <div
                  className="mobile-detail-row"
                  data-formula-cell={`discount:${expense.id}`}
                >
                  <span>Discount</span>
                  <FormulaTarget trace={discountTrace}>{discountDisplay}</FormulaTarget>
                </div>
                <div
                  className="mobile-detail-row is-total"
                  data-formula-cell={`discounted:${expense.id}`}
                >
                  <span>Discounted</span>
                  <FormulaTarget trace={discountedTrace}>{discountedDisplay}</FormulaTarget>
                </div>
              </>
            )}
          </div>
        </details>
      )}
    </article>
  );
}
