import React, { useEffect, useRef, useState } from 'react';
import { useDialogFocusTrap } from '../useDialogFocusTrap.js';
import PersonDot from './PersonDot.jsx';

export default function MobileSummarySheet({
  ledger,
  rows,
  totals,
  formatMoney,
  onChangeSettlementChoice,
  focusPersonId = null,
  onClose,
}) {
  const sheetRef = useRef(null);
  const focusCardRef = useRef(null);
  useDialogFocusTrap(sheetRef, onClose);
  const [expandedPersonId, setExpandedPersonId] = useState(focusPersonId);

  useEffect(() => {
    if (!focusPersonId) return undefined;
    const frame = requestAnimationFrame(() => {
      const sheet = sheetRef.current;
      const card = focusCardRef.current;
      if (!sheet || !card) return;
      const delta = card.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
      sheet.scrollTop += delta - 14;
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPersonId]);
  const serviceChargeEnabled = ledger.serviceChargeEnabled !== false;
  const discountEnabled = ledger.discountEnabled !== false;
  const groupNameById = new Map(
    ledger.groups.map((group) => [group.id, group.name?.trim() || 'Untitled group']),
  );
  const strategy = ledger.settlementStrategy === 'hub' ? 'hub' : 'greedy';
  const hubCollectorId = ledger.people.some((person) => person.id === ledger.hubCollectorId)
    ? ledger.hubCollectorId
    : ledger.people[0]?.id || null;
  const settlementChoice = strategy === 'hub' && hubCollectorId
    ? `hub:${hubCollectorId}`
    : 'greedy';
  const selectedHubPerson = settlementChoice.startsWith('hub:')
    ? ledger.people.find((person) => person.id === settlementChoice.slice(4))
    : null;
  const transfers = totals.settlements || [];
  const rowName = (row) => row.name?.trim() || 'Untitled item';
  const groupSummaries = ledger.groups.map((group) => {
    const groupRows = rows.filter((row) => row.groupId === group.id);
    const groupExpenses = ledger.expenses.filter((expense) => expense.groupId === group.id);
    return {
      group,
      itemCount: groupExpenses.length,
      charge: groupRows.reduce((sum, row) => sum + Math.round((Number(row.amount) || 0) * 100), 0),
      serviceCharge: groupRows.reduce((sum, row) => sum + row.serviceChargeCents, 0),
      total: groupRows.reduce((sum, row) => sum + row.totalCents, 0),
      discount: groupRows.reduce((sum, row) => sum + row.discountCents, 0),
      discounted: groupRows.reduce((sum, row) => sum + row.discountedCents, 0),
    };
  });

  return (
    <div
      className="dialog-backdrop mobile-summary-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="mobile-summary-sheet"
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="mobile-summary-title"
      >
        <button
          className="dialog-close"
          type="button"
          data-dialog-initial-focus
          aria-label="Close summary"
          onClick={onClose}
        >
          ×
        </button>
        <span className="dialog-kicker">LEDGER SUMMARY</span>
        <h2 id="mobile-summary-title">{ledger.title?.trim() || 'Untitled ledger'}</h2>
        <p className="mobile-summary-sheet-sub">
          {groupSummaries.reduce((sum, item) => sum + item.itemCount, 0)} items ·{' '}
          {ledger.people.length} {ledger.people.length === 1 ? 'person' : 'people'}
        </p>

        <div className="mobile-summary-sheet-body">
          <section className="mobile-summary-card" aria-label="Grand total breakdown">
            <div className="mobile-summary-head">
              <h3>Grand total</h3>
            </div>
            <div className="mobile-summary-grid">
              <div className="mobile-summary-metric">
                <span>Charge</span>
                <strong>{formatMoney(totals.charge)}</strong>
              </div>
              {serviceChargeEnabled && (
                <>
                  <div className="mobile-summary-metric">
                    <span>Service charge</span>
                    <strong>{totals.serviceCharge === 0 ? '—' : formatMoney(totals.serviceCharge)}</strong>
                  </div>
                  <div className="mobile-summary-metric">
                    <span>Total</span>
                    <strong>{totals.total === 0 ? '—' : formatMoney(totals.total)}</strong>
                  </div>
                </>
              )}
              {discountEnabled && (
                <>
                  <div className="mobile-summary-metric">
                    <span>Discount</span>
                    <strong>{totals.discount === 0 ? '—' : formatMoney(totals.discount)}</strong>
                  </div>
                  <div className="mobile-summary-metric is-highlight">
                    <span>Discounted</span>
                    <strong>{totals.discounted === 0 ? '—' : formatMoney(totals.discounted)}</strong>
                  </div>
                </>
              )}
              {!discountEnabled && (
                <div className="mobile-summary-metric is-highlight">
                  <span>Grand total</span>
                  <strong>{formatMoney(totals.discounted)}</strong>
                </div>
              )}
            </div>
          </section>

          <section className="mobile-summary-sheet-section" aria-label="Group subtotals">
            <div className="mobile-summary-head">
              <h3>Group subtotals</h3>
            </div>
            <div className="mobile-summary-group-list">
              {groupSummaries.map((item) => (
                <article className="mobile-summary-group-card" key={item.group.id}>
                  <div className="mobile-summary-group-head">
                    <strong>{item.group.name || 'Untitled group'}</strong>
                    <span>
                      {item.group.serviceChargePercent ?? 0}% · ×{item.group.discountFactor ?? 1}
                    </span>
                  </div>
                  <div className="mobile-group-card-grid">
                    <div><span>Charge</span><strong>{formatMoney(item.charge)}</strong></div>
                    {serviceChargeEnabled && (
                      <div><span>Service</span><strong>{item.serviceCharge === 0 ? '—' : formatMoney(item.serviceCharge)}</strong></div>
                    )}
                    {discountEnabled && (
                      <div><span>Discount</span><strong>{item.discount === 0 ? '—' : formatMoney(item.discount)}</strong></div>
                    )}
                    <div className="is-highlight"><span>Discounted</span><strong>{formatMoney(item.discounted)}</strong></div>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="mobile-summary-sheet-section" aria-label="People balances">
            <div className="mobile-summary-head">
              <h3>Who owes what</h3>
            </div>
            <div className="mobile-people-summary">
              {ledger.people.map((person) => {
                const personTotals = totals.people[person.id] || {};
                const rawBalance = personTotals.balance || 0;
                const balance = Math.sign(rawBalance) * Math.round(Math.abs(rawBalance));
                const paid = personTotals.paid || 0;
                const share = personTotals.share || 0;
                const balanceText = balance > 0 ? `+${formatMoney(balance)}` : formatMoney(balance);
                const status = balance > 0 ? 'gets back' : balance < 0 ? 'owes' : 'settled';
                const isExpanded = expandedPersonId === person.id;
                const paidRows = rows.filter((row) => row.payer === person.id);
                const shareRows = rows.filter((row) => (Number(row.ratios?.[person.id]) || 0) > 0);
                return (
                  <article
                    className={`mobile-person-card ${balance > 0 ? 'is-positive' : balance < 0 ? 'is-negative' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                    key={person.id}
                    ref={focusPersonId === person.id ? focusCardRef : null}
                  >
                    <button
                      type="button"
                      className="mobile-summary-person-toggle"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedPersonId(isExpanded ? null : person.id)}
                    >
                      <span className="mobile-person-card-name">
                        <PersonDot color={person.color} />
                        <strong>{person.name}</strong>
                      </span>
                      <span className="mobile-person-card-summary">
                        <span className="mobile-person-status">{status}</span>
                        <strong>{balanceText}</strong>
                        <span aria-hidden="true">{isExpanded ? '⌃' : '⌄'}</span>
                      </span>
                    </button>
                    <div className="mobile-person-metrics">
                      <div>
                        <span>Paid</span>
                        <strong>{formatMoney(paid)}</strong>
                      </div>
                      <div>
                        <span>Share of costs</span>
                        <strong>{formatMoney(share)}</strong>
                      </div>
                      <div className="mobile-person-net">
                        <span>Net balance</span>
                        <strong>{balanceText}</strong>
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="mobile-person-breakdown">
                        <div className="mobile-person-breakdown-section">
                          <h4>Paid by {person.name}</h4>
                          {paidRows.length ? (
                            <ul>
                              {paidRows.map((row) => (
                                <li key={`paid-${row.id}`}>
                                  <span>
                                    {rowName(row)}
                                    <small>{groupNameById.get(row.groupId) || 'Untitled group'}</small>
                                  </span>
                                  <strong>{formatMoney(row.discountedCents)}</strong>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>No expenses are paid by {person.name}.</p>
                          )}
                          <div className="mobile-breakdown-total">
                            <span>Total paid</span>
                            <strong>{formatMoney(paid)}</strong>
                          </div>
                        </div>
                        <div className="mobile-person-breakdown-section">
                          <h4>{person.name}&apos;s share of costs</h4>
                          {shareRows.length ? (
                            <ul>
                              {shareRows.map((row) => {
                                const ratio = Number(row.ratios?.[person.id]) || 0;
                                const ratioTotal = ledger.people.reduce(
                                  (sum, item) => sum + (Number(row.ratios?.[item.id]) || 0),
                                  0,
                                );
                                return (
                                  <li key={`share-${row.id}`}>
                                    <span>
                                      {rowName(row)}
                                      <small>
                                        {formatMoney(row.discountedCents)} × {ratio} ÷ {ratioTotal}
                                      </small>
                                    </span>
                                    <strong>{formatMoney(row.shares?.[person.id] || 0)}</strong>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <p>No expenses include {person.name}.</p>
                          )}
                          <div className="mobile-breakdown-total">
                            <span>Share of costs</span>
                            <strong>{formatMoney(share)}</strong>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="mobile-settle-card" aria-label="Settle up">
            <div className="mobile-settle-head">
              <h3>Settle up</h3>
              <label className="mobile-settle-strategy">
                <span className="sr-only">Settlement strategy</span>
                <span className="settlement-select-control">
                  {selectedHubPerson && <PersonDot color={selectedHubPerson.color} />}
                  <select
                    className="settlement-select"
                    aria-label="Settlement strategy"
                    value={settlementChoice}
                    onChange={(event) => onChangeSettlementChoice?.(event.target.value)}
                  >
                    <option value="greedy">Greedy</option>
                    {ledger.people.map((person) => (
                      <option key={person.id} value={`hub:${person.id}`}>
                        Hub: {person.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            </div>
            {transfers.length ? (
              <ul className="mobile-transfer-list">
                {transfers.map((transfer, index) => {
                  const fromPerson = ledger.people.find((person) => person.id === transfer.fromId);
                  const toPerson = ledger.people.find((person) => person.id === transfer.toId);
                  return (
                    <li key={`${transfer.fromId}-${transfer.toId}-${index}`}>
                      <span className="mobile-transfer-people">
                        <span>
                          <PersonDot color={fromPerson?.color || '#6678db'} />
                          {fromPerson?.name || 'Unknown'}
                        </span>
                        <span className="mobile-transfer-arrow" aria-hidden="true">→</span>
                        <span>
                          <PersonDot color={toPerson?.color || '#28a58d'} />
                          {toPerson?.name || 'Unknown'}
                        </span>
                      </span>
                      <strong>{formatMoney(transfer.amountCents)}</strong>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mobile-all-settled">All settled.</p>
            )}
            <p className="mobile-settle-disclaimer">
              Settlement suggestions are estimates. Verify totals and amounts before sending money.
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
