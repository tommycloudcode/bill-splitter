import React, { useEffect, useState } from 'react';
import { toCents } from '../ledger.js';
import ExpenseColumns from './ExpenseColumns.jsx';
import ExpenseRow from './ExpenseRow.jsx';

export default function ExpenseGroup({
  group,
  groupIndex,
  ledger,
  rows,
  totals,
  formatMoney,
  minWidth,
  expenseRowProps,
  groupDragType,
  draggedExpense,
  draggedGroup,
  dropTarget,
  draggedGroupRef,
  setDraggedGroup,
  setDropTarget,
  isGroupDrag,
  getDraggedGroupId,
  getGroupDropPosition,
  handleGroupDrop,
  clearGroupDrag,
  addExpense,
  renameGroup,
  updateGroupServiceChargePercent,
  updateGroupDiscountFactor,
  toggleGroup,
  removeGroup,
}) {
  const groupId = group.id;
  const serviceChargeEnabled = ledger.serviceChargeEnabled !== false;
  const discountEnabled = ledger.discountEnabled !== false;
  const columnCount = ledger.people.length + 4
    + (serviceChargeEnabled ? 2 : 0)
    + (discountEnabled ? 2 : 0);
  const settlementSpacerCount = 2
    + (serviceChargeEnabled ? 2 : 0)
    + (discountEnabled ? 2 : 0);
  const [discountFactorDraft, setDiscountFactorDraft] = useState(String(group.discountFactor ?? 1));
  const [serviceChargePercentDraft, setServiceChargePercentDraft] = useState(
    String(group.serviceChargePercent ?? 0),
  );
  useEffect(() => {
    setDiscountFactorDraft(String(group.discountFactor ?? 1));
  }, [group.discountFactor]);
  useEffect(() => {
    setServiceChargePercentDraft(String(group.serviceChargePercent ?? 0));
  }, [group.serviceChargePercent]);
  const expenses = ledger.expenses.filter((expense) => expense.groupId === groupId);
  const groupRows = rows.filter((row) => row.groupId === groupId);
  const groupTotal = groupRows.reduce((sum, row) => sum + row.discountedCents, 0);
  const groupCharge = expenses.reduce((sum, expense) => sum + toCents(expense.amount), 0);
  const groupServiceCharge = groupRows.reduce((sum, row) => sum + row.serviceChargeCents, 0);
  const groupSubtotal = groupRows.reduce((sum, row) => sum + row.totalCents, 0);
  const groupDiscount = groupRows.reduce((sum, row) => sum + row.discountCents, 0);
  const settlement = ledger.people.map((person) => {
    const personTotals = totals.people[person.id] || {};
    const rawBalance = personTotals.balance || 0;
    return {
      person,
      paid: personTotals.paid || 0,
      balance: Math.sign(rawBalance) * Math.round(Math.abs(rawBalance)),
    };
  });
  const dropKey = `group:${groupId}`;
  const isExpenseGroupTarget = draggedExpense
    && dropTarget?.type === 'group'
    && dropTarget.groupId === groupId;
  const groupDropPosition = draggedGroup
    && dropTarget?.type === 'group'
    && dropTarget.groupId === groupId
    ? dropTarget.position
    : null;
  const groupDropAfterGrandTotal = groupDropPosition === 'after'
    && groupIndex === ledger.groups.length - 1;
  const sectionDropPosition = groupDropAfterGrandTotal ? null : groupDropPosition;
  const insertionRows = expenses.length
    ? expenses.flatMap((expense) => [
      <tr className="row-insertion-row" key={`insert-before-${expense.id}`}>
        <td className="row-insertion-cell" colSpan={columnCount}>
          <button
            className="row-insert-button"
            type="button"
            aria-label={`Add item to ${group.name} before ${expense.name || 'this item'}`}
            title="Add item at this position"
            onClick={() => addExpense(groupId, expense.id)}
          >＋</button>
        </td>
      </tr>,
      <ExpenseRow
        key={expense.id}
        expense={expense}
        row={rows.find((item) => item.id === expense.id)}
        serviceChargeEnabled={serviceChargeEnabled}
        discountEnabled={discountEnabled}
        {...expenseRowProps}
      />,
    ])
    : null;

  return (
    <section
      className={`ledger-section ${draggedGroup === groupId ? 'is-dragging' : ''} ${sectionDropPosition ? `group-drop-${sectionDropPosition}` : ''}`}
      key={dropKey}
      onDragOver={(event) => {
        if (!isGroupDrag(event)) return;
        event.preventDefault();
        const sourceGroupId = getDraggedGroupId(event);
        if (sourceGroupId === groupId) {
          setDropTarget(null);
          return;
        }
        const position = getGroupDropPosition(event);
        setDropTarget((current) => (
          current?.type === 'group'
            && current.groupId === groupId
            && current.position === position
            ? current
            : { type: 'group', groupId, position }
        ));
      }}
      onDrop={(event) => handleGroupDrop(event, groupId)}
    >
      <div
        className={`section-heading group-drop-target ${isExpenseGroupTarget ? 'is-drop-target' : ''}`}
        onDragOver={(event) => {
          if (isGroupDrag(event)) return;
          event.preventDefault();
          if (!draggedExpense && !draggedGroup) return;
          const position = 'after';
          setDropTarget((current) => (
            current?.type === 'group'
              && current.groupId === groupId
              && current.position === position
              ? current
              : { type: 'group', groupId, position }
          ));
        }}
        onDrop={(event) => handleGroupDrop(event, groupId, true)}
      >
        <div>
          <div className="section-title-row">
            <button
              className="group-collapse-toggle"
              type="button"
              aria-label={`${group.collapsed ? 'Expand' : 'Collapse'} ${group.name} group`}
              aria-expanded={!group.collapsed}
              title={`${group.collapsed ? 'Expand' : 'Collapse'} group`}
              onClick={() => toggleGroup(groupId)}
            >
              <span aria-hidden="true">{group.collapsed ? '▸' : '▾'}</span>
            </button>
            <button
              className="group-drag-handle"
              type="button"
              draggable
              aria-label={`Drag ${group.name} group to reorder`}
              title="Drag to reorder groups"
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData(groupDragType, groupId);
                event.dataTransfer.setData('text/plain', groupId);
                draggedGroupRef.current = groupId;
                setDraggedGroup(groupId);
                setDropTarget(null);
              }}
              onDragEnd={clearGroupDrag}
            >
              <span className="drag-grip" aria-hidden="true">⠿</span>
            </button>
            <span className="editable-text-wrap group-name-text-wrap">
              <input
                className="group-name-input"
                aria-label="Group name"
                maxLength={32}
                value={group.name}
                onChange={(event) => renameGroup(groupId, event.target.value)}
                onBlur={(event) => {
                  if (!event.currentTarget.value.trim()) renameGroup(groupId, 'New group');
                }}
              />
              <span className="editable-pencil" aria-hidden="true">✎</span>
            </span>
            {serviceChargeEnabled && (
              <label className="group-service-charge-setting">
                <span>Service charge %</span>
                <span className="editable-text-wrap group-service-charge-wrap">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label={`Service charge percentage for ${group.name}`}
                    value={serviceChargePercentDraft}
                    onChange={(event) => setServiceChargePercentDraft(event.target.value)}
                    onBlur={() => {
                      const saved = updateGroupServiceChargePercent(groupId, serviceChargePercentDraft);
                      if (!saved) setServiceChargePercentDraft(String(group.serviceChargePercent ?? 0));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                  />
                  <span className="editable-pencil" aria-hidden="true">✎</span>
                </span>
              </label>
            )}
            {discountEnabled && (
              <label className="group-discount-setting">
                <span>Discount factor</span>
                <span className="editable-text-wrap group-discount-factor-wrap">
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.0001"
                    aria-label={`Discount factor for ${group.name}`}
                    value={discountFactorDraft}
                    onChange={(event) => setDiscountFactorDraft(event.target.value)}
                    onBlur={() => {
                      const saved = updateGroupDiscountFactor(groupId, discountFactorDraft);
                      if (!saved) setDiscountFactorDraft(String(group.discountFactor ?? 1));
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                    }}
                  />
                  <span className="editable-pencil" aria-hidden="true">✎</span>
                </span>
              </label>
            )}
            <span className="row-count">{expenses.length} items</span>
            <button
              className="icon-button remove-group"
              type="button"
              aria-label={`Remove ${group.name} group`}
              title="Remove group"
              onClick={() => removeGroup(groupId)}
            >
              ×
            </button>
            <span className="group-total">{formatMoney(groupTotal)}</span>
          </div>
        </div>
      </div>
      <div className="table-scroll">
        <table className="expense-table" style={{ minWidth: `${minWidth}px` }}>
          <ExpenseColumns
            people={ledger.people}
            serviceChargeEnabled={serviceChargeEnabled}
            discountEnabled={discountEnabled}
          />
          <tbody>
            {!group.collapsed && expenses.length ? (
              <>
                {insertionRows}
                <tr className="row-insertion-row" key={`insert-after-${expenses[expenses.length - 1].id}`}>
                  <td className="row-insertion-cell" colSpan={columnCount}>
                    <button
                      className="row-insert-button"
                      type="button"
                      aria-label={`Add item to the end of ${group.name}`}
                      title="Add item at this position"
                      onClick={() => addExpense(groupId)}
                    >＋</button>
                  </td>
                </tr>
              </>
            ) : !group.collapsed ? (
              <tr className="empty-row">
                <td colSpan={columnCount}>
                  <button className="empty-add-row" type="button" onClick={() => addExpense(groupId)}>
                    ＋ Add first item
                  </button>
                </td>
              </tr>
            ) : null}
            <tr className="subtotal-row">
              <td>Subtotal</td>
              <td>{formatMoney(groupCharge)}</td>
              {serviceChargeEnabled && (
                <>
                  <td>{groupServiceCharge === 0 ? '—' : formatMoney(groupServiceCharge)}</td>
                  <td>{groupSubtotal === 0 ? '—' : formatMoney(groupSubtotal)}</td>
                </>
              )}
              {discountEnabled && (
                <>
                  <td className="discount-total">{groupDiscount === 0 ? '—' : formatMoney(groupDiscount)}</td>
                  <td>{groupTotal === 0 ? '—' : formatMoney(groupTotal)}</td>
                </>
              )}
              <td className="payer-cell" />
              {ledger.people.map((person) => {
                const personShare = groupRows.reduce((sum, row) => sum + (row.shares[person.id] || 0), 0);
                return <td key={person.id}>{formatMoney(personShare)}</td>;
              })}
              <td />
            </tr>
            {groupIndex === ledger.groups.length - 1 && (
              <>
                <tr className={`grand-total-row ${groupDropAfterGrandTotal ? 'group-drop-after-last' : ''}`}>
                  <td>Grand Total</td>
                  <td>{formatMoney(totals.charge)}</td>
                  {serviceChargeEnabled && (
                    <>
                      <td>{totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}</td>
                      <td>{totals.total === 0 ? '—' : formatMoney(totals.total)}</td>
                    </>
                  )}
                  {discountEnabled && (
                    <>
                      <td className="discount-total">{totals.discount === 0 ? '—' : formatMoney(totals.discount)}</td>
                      <td>{totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}</td>
                    </>
                  )}
                  <td className="payer-cell">Share of costs</td>
                  {ledger.people.map((person) => (
                    <td key={person.id}>{formatMoney(totals.people[person.id]?.share || 0)}</td>
                  ))}
                  <td />
                </tr>
                <tr className="settlement-row">
                  <td>Paid</td>
                  {Array.from({ length: settlementSpacerCount }, (_, index) => <td key={index} />)}
                  {settlement.map(({ person, paid }) => (
                    <td key={person.id}>{formatMoney(paid)}</td>
                  ))}
                  <td />
                </tr>
                <tr className="settlement-row net-balance-row">
                  <td>Net balance</td>
                  {Array.from({ length: settlementSpacerCount }, (_, index) => <td key={index} />)}
                  {settlement.map(({ person, balance }) => (
                    <td
                      className={balance > 0 ? 'net-balance-positive' : balance < 0 ? 'net-balance-negative' : ''}
                      key={person.id}
                    >
                      <span className="net-balance-amount">
                        {balance > 0 ? '+' : ''}{formatMoney(balance)}
                      </span>
                      <span className="net-balance-description">
                        {balance > 0 ? 'gets back' : balance < 0 ? 'owes' : 'settled'}
                      </span>
                    </td>
                  ))}
                  <td />
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
